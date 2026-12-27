import { describe, expect, test } from "bun:test";
import { type Project, prisma } from "@hotfix/db";
import { env } from "../../src/config/env";
import { CALM_MS, detectProject } from "../../src/modules/metrics/detector";
import { routeTotals } from "../../src/modules/metrics/metrics.service";
import { HOSTED_LIMITS } from "../../src/modules/quotas/quotas";
import { project, resetDb } from "./harness";

const NOW = new Date("2026-06-15T12:00:00.000Z");
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

function metric(
  p: Project,
  route: string,
  minute: Date,
  requests: number,
  errors5xx: number,
  latency: number[] = [],
) {
  return prisma.routeMetric.create({
    data: {
      projectId: p.id,
      route,
      minute,
      requests,
      errors5xx,
      timed: latency.reduce((a, b) => a + b, 0),
      latency,
    },
  });
}

const incidents = () =>
  prisma.incident.findMany({
    orderBy: { fingerprint: "asc" },
    include: { events: { select: { metadata: true } } },
  });

describe.skipIf(!process.env.TEST_DATABASE_URL)("spike and slowdown detection", () => {
  test("totals add up per route and stay inside the project and the windows", async () => {
    await resetDb();
    const p = await project();
    const other = await project();
    await metric(p, "/a", ago(10 * MIN), 1, 1, [1, 2]);
    await metric(p, "/a", ago(5 * MIN), 10, 0, [1, 0, 0, 0, 0, 0, 0, 0, 0, 4]);
    await metric(p, "/a", NOW, 100, 0);
    await metric(p, "/a", ago(10 * MIN + 1), 1000, 0);
    await metric(p, "/b", ago(60 * MIN), 3, 0);
    await metric(p, "/c'; --", ago(MIN), 7, 0);
    await metric(p, "/unasked", ago(MIN), 9, 0);
    await metric(other, "/a", ago(5 * MIN), 5000, 0);

    const empty = new Array(10).fill(0);
    const totals = await routeTotals(
      p.id,
      ["/a", "/b", "/c'; --", "/quiet"],
      [
        { from: ago(10 * MIN), to: NOW },
        { from: ago(61 * MIN), to: ago(59 * MIN) },
      ],
    );
    expect(Object.fromEntries(totals)).toEqual({
      "/a": { requests: 11, errors5xx: 1, latency: [2, 2, 0, 0, 0, 0, 0, 0, 0, 4] },
      "/b": { requests: 3, errors5xx: 0, latency: empty },
      "/c'; --": { requests: 7, errors5xx: 0, latency: empty },
    });
  });

  test("routes open incidents in the order the window was read, also for the last hosted slot", async () => {
    await resetDb();
    const p = await project();
    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: { subscriptionStatus: "active", currentPeriodEnd: new Date(Date.now() + DAY) },
    });
    for (const route of ["/z", "/m", "/a"])
      await metric(p, route, NOW, 100, route === "/z" ? 90 : 20);
    await prisma.$executeRaw`ANALYZE "RouteMetric"`;
    const read = await prisma.routeMetric.findMany({
      where: { projectId: p.id, minute: { gte: ago(10 * MIN), lte: NOW } },
    });
    const order = read.map((r) => `spike:${r.route}`);
    const opened = async () =>
      (await prisma.incident.findMany({ orderBy: { seq: "asc" } })).map((i) => [
        i.fingerprint,
        i.seq,
      ]);

    env.HOSTED = true;
    try {
      const day = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
      await prisma.usageCounter.create({
        data: {
          workspaceId: p.workspaceId,
          kind: "incidents",
          day,
          count: HOSTED_LIMITS.incidentsPerDay - 1,
        },
      });
      await detectProject(p.id, NOW);
      expect(await opened()).toEqual([[order[0]!, 1]]);

      await prisma.usageCounter.deleteMany();
      await detectProject(p.id, NOW);
      expect(await opened()).toEqual(order.map((fingerprint, i) => [fingerprint, i + 1]));
    } finally {
      env.HOSTED = false;
    }
  });

  test("opens incidents from both ends of the window, skips muted routes, then resolves", async () => {
    await resetDb();
    const p = await prisma.project.update({
      where: { id: (await project()).id },
      data: { mutedRoutes: ["/muted"] },
    });
    // Baseline: the same hour yesterday, whose end is exclusive.
    for (const route of ["/spike", "/muted", "/slow"]) {
      await metric(p, route, ago(DAY + 30 * MIN), 100, 1, [100]);
      await metric(p, route, ago(DAY - 30 * MIN), 100, 100, [0, 0, 0, 0, 0, 0, 0, 0, 0, 100]);
    }
    for (const route of ["/spike", "/muted"]) {
      await metric(p, route, ago(10 * MIN), 50, 10);
      await metric(p, route, NOW, 50, 10);
    }
    await metric(p, "/slow", ago(MIN), 100, 0, [0, 0, 0, 0, 100]);

    await detectProject(p.id, NOW);
    const opened = await incidents();
    expect(opened.map((i) => [i.fingerprint, i.status, i.severity, i.title])).toEqual([
      ["slow:/slow", "open", "high", "/slow got slower: p95 48ms → 780ms"],
      ["spike:/spike", "open", "high", "5xx on /spike went from 1% to 20%"],
    ]);
    expect(opened[1]?.events).toEqual([
      {
        metadata: {
          route: "/spike",
          kind: "spike",
          rate: 0.2,
          baseRate: 0.01,
          errors: 20,
          requests: 100,
        },
      },
    ]);

    const calm = new Date(NOW.getTime() + 11 * MIN);
    await detectProject(p.id, calm);
    expect((await incidents()).map((i) => i.calmSince)).toEqual([calm, calm]);
    await detectProject(p.id, new Date(calm.getTime() + CALM_MS));
    expect((await incidents()).map((i) => i.status)).toEqual(["resolved", "resolved"]);
  });
});
