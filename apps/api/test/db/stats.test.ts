import { afterEach, expect, setSystemTime, test } from "bun:test";
import { type Project, prisma } from "@hotfix/db";
import { formatShortId } from "@hotfix/shared";
import { getAnalytics } from "../../src/modules/stats/analytics.service";
import { getOverview } from "../../src/modules/stats/stats.service";
import { incident, project, resetDb, workspace } from "./harness";

afterEach(() => {
  setSystemTime();
});

test.skipIf(!process.env.TEST_DATABASE_URL)(
  "overview counts all active incidents and previews the four most recent",
  async () => {
    await resetDb();
    const p = await project();
    const stages = [
      "queued",
      "analyzing",
      "fixing",
      "pr_open",
      "queued",
      "diagnosed",
      "fix_ready",
    ] as const;
    for (const [seq, stage] of stages.entries()) {
      await incident(p, { seq, stage, fingerprint: String(seq), lastSeenAt: new Date(seq * 1000) });
    }
    await incident(p, { seq: 7, fingerprint: "7", stage: "queued", status: "resolved" });

    const stats = await getOverview(p.workspaceId);
    expect(stats.inFlight.map((i) => i.stage)).toEqual([
      "queued",
      "pr_open",
      "fixing",
      "analyzing",
    ]);
    expect(stats.workingCount).toBe(5);
    expect(stats.openIncidents).toBe(7);
  },
);

const NOW = new Date("2026-06-15T12:30:00.000Z");

/** Two projects in one workspace and one in another, with events on both sides of midnight UTC. */
async function seedEvents() {
  await resetDb();
  const p = await project();
  const second = await prisma.project.create({
    data: {
      workspaceId: p.workspaceId,
      name: "Second",
      slug: "second",
      repoOwner: "team",
      repoName: "second",
      ingestKey: crypto.randomUUID(),
    },
  });
  const outsider = await project();
  const add = async (on: Project, times: string[]) => {
    const { id } = await incident(on, {
      seq: on === second ? 2 : 1,
      firstSeenAt: new Date("2026-01-01T00:00:00Z"),
    });
    for (const at of times)
      await prisma.event.create({
        data: {
          incidentId: id,
          projectId: on.id,
          level: "error",
          source: on === second ? "sentry" : "http",
          message: at,
          occurredAt: new Date(at),
          receivedAt: new Date(at),
        },
      });
  };
  await add(p, [
    "2026-06-12T23:59:59.999Z",
    "2026-06-13T00:00:00.000Z",
    "2026-06-13T23:59:59.999Z",
    "2026-06-15T00:00:00.000Z",
    "2026-06-15T12:10:00.000Z",
  ]);
  await add(second, ["2026-06-13T08:00:00.000Z", "2026-06-15T12:20:00.000Z"]);
  await add(outsider, ["2026-06-15T12:25:00.000Z"]);
  return p;
}

test.skipIf(!process.env.TEST_DATABASE_URL)(
  "overview counts events per UTC day and lists the newest across the workspace's projects",
  async () => {
    const p = await seedEvents();
    setSystemTime(NOW);
    const stats = await getOverview(p.workspaceId, 2);
    expect(stats.series.map((d) => [d.date, d.events])).toEqual([
      ["2026-06-13", 3],
      ["2026-06-14", 0],
      ["2026-06-15", 3],
    ]);
    expect(stats.signals.map((s) => s.message)).toEqual([
      "2026-06-15T12:20:00.000Z",
      "2026-06-15T12:10:00.000Z",
      "2026-06-15T00:00:00.000Z",
      "2026-06-13T23:59:59.999Z",
      "2026-06-13T08:00:00.000Z",
      "2026-06-13T00:00:00.000Z",
    ]);
    expect(stats.signals[0]?.projectName).toBe("Second");
    expect(stats.lastEventAt).toBe("2026-06-15T12:20:00.000Z");
  },
);

test.skipIf(!process.env.TEST_DATABASE_URL)(
  "signals read in full before a prune are kept, with their own incident and project",
  async () => {
    const p = await seedEvents();
    const expected = await prisma.event.findMany({
      where: { project: { workspaceId: p.workspaceId } },
      orderBy: { receivedAt: "desc" },
      take: 6,
      include: { incident: { include: { project: true } } },
    });
    const queryRaw = prisma.$queryRaw;
    const pruning = async (...args: Parameters<typeof queryRaw>) => {
      const rows = (await queryRaw.apply(prisma, args)) as { id?: string }[];
      const ids = rows.flatMap((r) => (r.id ? [r.id] : []));
      await prisma.event.deleteMany({ where: { id: { in: ids } } });
      return rows;
    };
    Object.defineProperty(prisma, "$queryRaw", { value: pruning, configurable: true });
    const stats = await getOverview(p.workspaceId).finally(() => {
      Object.defineProperty(prisma, "$queryRaw", { value: queryRaw, configurable: true });
    });
    expect(await prisma.event.count({ where: { project: { workspaceId: p.workspaceId } } })).toBe(
      1,
    );
    expect(stats.signals).toEqual(
      expected.map((e) => ({
        id: e.id,
        incidentId: e.incident.id,
        shortId: formatShortId(e.incident.seq),
        projectName: e.incident.project.name,
        source: e.source,
        level: e.level,
        message: e.message,
        culprit: e.incident.culprit,
        environment: e.environment,
        occurredAt: e.occurredAt.toISOString(),
      })),
    );
  },
);

test.skipIf(!process.env.TEST_DATABASE_URL)(
  "a workspace without projects has an empty overview and analytics",
  async () => {
    await resetDb();
    const { id } = await workspace();
    const stats = await getOverview(id, 1);
    expect(stats.signals).toEqual([]);
    expect(stats.lastEventAt).toBeNull();
    expect((await getAnalytics(id, "7d")).buckets.every((b) => b.events === 0)).toBe(true);
  },
);

test.skipIf(!process.env.TEST_DATABASE_URL)(
  "analytics buckets events by UTC hour or day and totals them per project",
  async () => {
    const p = await seedEvents();
    setSystemTime(NOW);
    const week = await getAnalytics(p.workspaceId, "7d");
    expect(week.buckets.map((b) => b.events)).toEqual([0, 0, 0, 1, 3, 0, 3]);
    expect(week.projects.map((r) => [r.name, r.events])).toEqual([
      ["App", 5],
      ["Second", 2],
    ]);
    const day = await getAnalytics(p.workspaceId, "24h");
    expect(day.buckets).toHaveLength(24);
    expect(day.buckets.filter((b) => b.events).map((b) => [b.start, b.events])).toEqual([
      ["2026-06-15T00:00:00.000Z", 1],
      ["2026-06-15T12:00:00.000Z", 2],
    ]);
  },
);
