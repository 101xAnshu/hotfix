import { prisma } from "@hotfix/db";
import type { OverviewStatsDTO, Severity } from "@hotfix/shared";
import { incidentSummaryInclude, toIncidentSummaryDTO } from "../incidents/incidents.mapper";

const DAY = 24 * 60 * 60 * 1000;

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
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
    prisma.event.findMany({
      where: { projectId: { in: projectIds }, receivedAt: { gte: since } },
      select: { receivedAt: true },
    }),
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
    const row = series.get(dayKey(e.receivedAt));
    if (row) row.events++;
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

  return {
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
