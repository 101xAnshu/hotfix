import { type EventLevel, type EventSource, type Prisma, prisma } from "@hotfix/db";
import { formatShortId, type OverviewStatsDTO, type Severity } from "@hotfix/shared";
import { incidentSummaryInclude, toIncidentSummaryDTO } from "../incidents/incidents.mapper";

const DAY = 24 * 60 * 60 * 1000;

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

interface SignalRow {
  id: string;
  incidentId: string;
  seq: number;
  projectName: string;
  source: EventSource;
  level: EventLevel;
  message: string;
  culprit: string | null;
  environment: string | null;
  occurredAt: Date;
  receivedAt: Date;
}

/**
 * The newest events across the projects, reading only the newest few of each from the index.
 * One statement, so an event pruned meanwhile can't leave a gap.
 */
function latestSignals(projectIds: string[], take: number) {
  return prisma.$queryRaw<SignalRow[]>`
    SELECT e.id, e."incidentId", i.seq, p.name AS "projectName", e.source, e.level, e.message,
           i.culprit, e.environment, e."occurredAt", e."receivedAt"
      FROM unnest(${projectIds}::text[]) AS scope(id)
     CROSS JOIN LATERAL (
       SELECT * FROM "Event"
        WHERE "projectId" = scope.id
        ORDER BY "receivedAt" DESC
        LIMIT ${take}
     ) e
      JOIN "Incident" i ON i.id = e."incidentId"
      JOIN "Project" p ON p.id = i."projectId"
     ORDER BY e."receivedAt" DESC
     LIMIT ${take}`;
}

export async function getOverview(workspaceId: string, days = 14): Promise<OverviewStatsDTO> {
  const now = Date.now();
  const since = new Date(now - days * DAY);
  since.setUTCHours(0, 0, 0, 0);
  const projectIds = (
    await prisma.project.findMany({ where: { workspaceId }, select: { id: true } })
  ).map((p) => p.id);

  const [
    openIncidents,
    eventsLast24h,
    prsOpened7d,
    prsMerged7d,
    mergedFixes,
    bySeverityRows,
    recent,
    events,
    incidents,
    fixes,
  ] = await Promise.all([
    prisma.incident.count({ where: { workspaceId, status: "open" } }),
    prisma.event.count({
      where: { projectId: { in: projectIds }, receivedAt: { gte: new Date(now - DAY) } },
    }),
    prisma.fix.count({
      where: {
        incident: { workspaceId },
        prNumber: { not: null },
        createdAt: { gte: new Date(now - 7 * DAY) },
      },
    }),
    prisma.fix.count({
      where: {
        incident: { workspaceId },
        status: "merged",
        mergedAt: { gte: new Date(now - 7 * DAY) },
      },
    }),
    prisma.fix.findMany({
      where: {
        incident: { workspaceId },
        status: "merged",
        mergedAt: { gte: new Date(now - 30 * DAY) },
      },
      select: { mergedAt: true, incident: { select: { firstSeenAt: true } } },
    }),
    prisma.incident.groupBy({
      by: ["severity"],
      where: { workspaceId, status: "open" },
      _count: { _all: true },
    }),
    prisma.incident.findMany({
      where: { workspaceId },
      orderBy: { lastSeenAt: "desc" },
      take: 6,
      include: incidentSummaryInclude,
    }),
    prisma.$queryRaw<{ day: Date; count: number }[]>`
      SELECT date_trunc('day', "receivedAt") AS day, COUNT(*)::float8 AS count
        FROM "Event"
       WHERE "projectId" = ANY(${projectIds}) AND "receivedAt" >= ${since}
       GROUP BY 1`,
    prisma.incident.findMany({
      where: { workspaceId, firstSeenAt: { gte: since } },
      select: { firstSeenAt: true },
    }),
    prisma.fix.findMany({
      where: { incident: { workspaceId }, prNumber: { not: null }, createdAt: { gte: since } },
      select: { createdAt: true },
    }),
  ]);

  const series = new Map<
    string,
    { date: string; events: number; incidents: number; fixes: number }
  >();
  for (let t = since.getTime(); t <= now; t += DAY) {
    const k = dayKey(new Date(t));
    series.set(k, { date: k, events: 0, incidents: 0, fixes: 0 });
  }
  for (const e of events) {
    const row = series.get(dayKey(e.day));
    if (row) row.events = e.count;
  }
  for (const i of incidents) {
    const row = series.get(dayKey(i.firstSeenAt));
    if (row) row.incidents++;
  }
  for (const f of fixes) {
    const row = series.get(dayKey(f.createdAt));
    if (row) row.fixes++;
  }

  const ttf = mergedFixes
    .filter((f) => f.mergedAt)
    .map((f) => (f.mergedAt!.getTime() - f.incident.firstSeenAt.getTime()) / 60_000);
  const bySeverity: Record<Severity, number> = { low: 0, medium: 0, high: 0, critical: 0 };
  for (const row of bySeverityRows) bySeverity[row.severity] = row._count._all;

  const workingWhere: Prisma.IncidentWhereInput = {
    workspaceId,
    status: "open",
    stage: { in: ["queued", "analyzing", "fixing", "pr_open"] },
  };
  const weekAgo = new Date(now - 7 * DAY);
  const [workingCount, inFlight, signalRows, openedWeek, fixesWeek] = await Promise.all([
    prisma.incident.count({ where: workingWhere }),
    prisma.incident.findMany({
      where: workingWhere,
      orderBy: { lastSeenAt: "desc" },
      take: 4,
      include: incidentSummaryInclude,
    }),
    latestSignals(projectIds, 6),
    prisma.incident.findMany({
      where: { workspaceId, firstSeenAt: { gte: weekAgo } },
      select: { id: true, seq: true, title: true, firstSeenAt: true },
      orderBy: { firstSeenAt: "asc" },
      take: 40,
    }),
    prisma.fix.findMany({
      where: {
        incident: { workspaceId },
        OR: [
          { createdAt: { gte: weekAgo }, prNumber: { not: null } },
          { mergedAt: { gte: weekAgo } },
        ],
      },
      select: {
        createdAt: true,
        mergedAt: true,
        prNumber: true,
        incident: { select: { id: true, seq: true, title: true } },
      },
      take: 40,
    }),
  ]);

  const timeline: OverviewStatsDTO["timeline"] = [
    ...openedWeek.map((i) => ({
      incidentId: i.id,
      shortId: formatShortId(i.seq),
      title: i.title,
      kind: "opened" as const,
      at: i.firstSeenAt.toISOString(),
    })),
    ...fixesWeek.flatMap((f) => {
      const base = {
        incidentId: f.incident.id,
        shortId: formatShortId(f.incident.seq),
        title: f.incident.title,
      };
      const items: OverviewStatsDTO["timeline"] = [];
      if (f.prNumber && f.createdAt >= weekAgo)
        items.push({ ...base, kind: "pr", at: f.createdAt.toISOString() });
      if (f.mergedAt && f.mergedAt >= weekAgo)
        items.push({ ...base, kind: "merged", at: f.mergedAt.toISOString() });
      return items;
    }),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return {
    inFlight: inFlight.map(toIncidentSummaryDTO),
    signals: signalRows.map((e) => ({
      id: e.id,
      incidentId: e.incidentId,
      shortId: formatShortId(e.seq),
      projectName: e.projectName,
      source: e.source,
      level: e.level,
      message: e.message.split("\n")[0]!.slice(0, 240),
      culprit: e.culprit,
      environment: e.environment,
      occurredAt: e.occurredAt.toISOString(),
    })),
    timeline,
    lastEventAt: signalRows[0]?.receivedAt.toISOString() ?? null,
    workingCount,
    openIncidents,
    eventsLast24h,
    prsOpened7d,
    prsMerged7d,
    meanTimeToFixMinutes: ttf.length
      ? Math.round(ttf.reduce((a, b) => a + b, 0) / ttf.length)
      : null,
    series: [...series.values()],
    bySeverity,
    recent: recent.map(toIncidentSummaryDTO),
  };
}
