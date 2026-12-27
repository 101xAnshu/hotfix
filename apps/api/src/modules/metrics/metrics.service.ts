import { Prisma, prisma } from "@hotfix/db";
import {
  addHistograms,
  aggregateSamples,
  emptyHistogram,
  LATENCY_BUCKETS,
  type MinuteMetric,
  percentile,
  type RequestSample,
  type WindowStats,
} from "@hotfix/shared/logs";
import { logger } from "../../lib/logger";

/** Requests older than this are dropped. */
export const METRIC_RETENTION_DAYS = 8;
/** Routes per batch, so one noisy client can't create thousands of rows at once. */
const MAX_ROUTES_PER_BATCH = 200;

/** Add a batch of request samples to the per-minute counters (merged in the database). */
export async function recordSamples(projectId: string, samples: RequestSample[]): Promise<void> {
  if (samples.length === 0) return;
  const cutoff = Date.now() - METRIC_RETENTION_DAYS * 24 * 60 * 60_000;
  const rows = aggregateSamples(samples)
    .filter((m) => m.minute.getTime() > cutoff && m.minute.getTime() < Date.now() + 5 * 60_000)
    .slice(0, MAX_ROUTES_PER_BATCH);
  if (rows.length === 0) return;
  try {
    await addMinuteMetrics(projectId, rows);
  } catch (err) {
    // When Postgres rejected the statement nothing was stored, and writing the rows one by one
    // leaves out only the bad one. After anything else, such as a lost connection, the batch may
    // have been committed: writing it again could count it twice.
    if (rows.length === 1 || !rejectedByDatabase(err)) {
      logger.warn("could not record route metrics", { projectId, routes: rows.length, err });
      return;
    }
    for (const m of rows) {
      try {
        await addMinuteMetrics(projectId, [m]);
      } catch (err) {
        logger.warn("could not record route metrics", { projectId, route: m.route, err });
      }
    }
  }
}

/** SQLSTATEs of a statement Postgres rolled back: bad data, constraint, conflict, limit or timeout. */
const ROLLED_BACK = /^(21|22|23|40(?!003)|53|54|55)|^57014$/;

/**
 * Whether nothing was stored for certain. Prisma wraps lost connections in the same error as
 * rejected statements, so only the reason underneath tells them apart.
 */
function rejectedByDatabase(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (err.code === "ECONNREFUSED") return true;
  const { cause } = (err.meta?.driverAdapterError ?? {}) as {
    cause?: { kind?: string; originalCode?: string };
  };
  return cause?.kind === "DatabaseNotReachable" || ROLLED_BACK.test(cause?.originalCode ?? "");
}

/** Rows are locked in key order, so batches with the same routes wait instead of deadlocking. */
async function addMinuteMetrics(projectId: string, rows: MinuteMetric[]): Promise<void> {
  // Half of a surrogate pair is stored as U+FFFD when sent as text, but isn't valid in JSON.
  const input = JSON.stringify(
    rows.map((m) => ({ ...m, route: m.route.replace(/\p{Surrogate}/gu, "\ufffd") })),
  );
  await prisma.$executeRaw`
    INSERT INTO "RouteMetric" (id, "projectId", route, minute, requests, "errors5xx", timed, latency)
    SELECT gen_random_uuid()::text, ${projectId}, m.route, m.minute, m.requests, m."errors5xx",
           m.timed, m.latency
      FROM json_to_recordset(${input}::json) AS m(
             route text, minute timestamp(3), requests int, "errors5xx" int, timed int, latency int[])
     ORDER BY m.route COLLATE "C", m.minute
    ON CONFLICT ("projectId", route, minute) DO UPDATE SET
      requests = "RouteMetric".requests + EXCLUDED.requests,
      "errors5xx" = "RouteMetric"."errors5xx" + EXCLUDED."errors5xx",
      timed = "RouteMetric".timed + EXCLUDED.timed,
      latency = ARRAY(
        SELECT COALESCE(t.a, 0) + COALESCE(t.b, 0)
          FROM unnest("RouteMetric".latency, EXCLUDED.latency) WITH ORDINALITY AS t(a, b, n)
         ORDER BY t.n
      )`;
}

export async function pruneMetrics(): Promise<void> {
  await prisma.routeMetric.deleteMany({
    where: { minute: { lt: new Date(Date.now() - METRIC_RETENTION_DAYS * 24 * 60 * 60_000) } },
  });
}

type Row = { route: string; minute: Date; requests: number; errors5xx: number; latency: number[] };

export function sumRows(rows: Row[]): WindowStats {
  return rows.reduce<WindowStats>(
    (acc, r) => ({
      requests: acc.requests + r.requests,
      errors5xx: acc.errors5xx + r.errors5xx,
      latency: addHistograms(acc.latency, r.latency),
    }),
    { requests: 0, errors5xx: 0, latency: emptyHistogram() },
  );
}

const LATENCY_SUMS = Prisma.join(
  Array.from(
    { length: LATENCY_BUCKETS },
    (_, i) => Prisma.sql`COALESCE(SUM(latency[${i + 1}::int]), 0)`,
  ),
);

/** The routes' totals over the given [from, to) windows, summed in Postgres. */
export async function routeTotals(
  projectId: string,
  routes: string[],
  windows: { from: Date; to: Date }[],
): Promise<Map<string, WindowStats>> {
  const within = Prisma.join(
    windows.map((w) => Prisma.sql`(minute >= ${w.from} AND minute < ${w.to})`),
    " OR ",
  );
  const rows = await prisma.$queryRaw<(WindowStats & { route: string })[]>`
    SELECT route,
           SUM(requests)::float8 AS requests,
           SUM("errors5xx")::float8 AS "errors5xx",
           ARRAY[${LATENCY_SUMS}]::float8[] AS latency
      FROM "RouteMetric"
     WHERE "projectId" = ${projectId}
       AND route = ANY(${routes})
       AND (${within})
     GROUP BY route`;
  return new Map(rows.map(({ route, ...totals }) => [route, totals]));
}

export interface MetricPoint {
  at: string;
  requests: number;
  errors: number;
  p95Ms: number | null;
}

/** A route's traffic in buckets of `bucketMinutes`, for the incident chart. */
export async function routeSeries(
  projectId: string,
  route: string,
  opts: { hours?: number; bucketMinutes?: number; until?: Date } = {},
): Promise<MetricPoint[]> {
  const hours = opts.hours ?? 3;
  const bucket = (opts.bucketMinutes ?? 5) * 60_000;
  const until = opts.until ?? new Date();
  const from = new Date(Math.floor((until.getTime() - hours * 3600_000) / bucket) * bucket);
  const rows = await prisma.routeMetric.findMany({
    where: { projectId, route, minute: { gte: from, lte: until } },
    select: { route: true, minute: true, requests: true, errors5xx: true, latency: true },
  });
  const points: MetricPoint[] = [];
  for (let t = from.getTime(); t <= until.getTime(); t += bucket) {
    const inBucket = rows.filter((r) => r.minute.getTime() >= t && r.minute.getTime() < t + bucket);
    const s = sumRows(inBucket);
    points.push({
      at: new Date(t).toISOString(),
      requests: s.requests,
      errors: s.errors5xx,
      p95Ms: percentile(s.latency, 0.95),
    });
  }
  return points;
}
