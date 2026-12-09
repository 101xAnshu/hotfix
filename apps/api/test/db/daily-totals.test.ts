import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { prisma } from "@hotfix/db";
import { env } from "../../src/config/env";
import {
  dailyTotals,
  recordDailyTotals,
  utcWeek,
  weeklyCohorts,
} from "../../src/modules/metrics/daily-totals";
import { fix, incident, project, resetDb } from "./harness";

const DAY = 24 * 60 * 60_000;

describe.skipIf(!process.env.TEST_DATABASE_URL)("daily totals", () => {
  beforeEach(resetDb);
  afterEach(() => {
    env.HOSTED = false;
  });

  test("counts a day's real activity and the running totals", async () => {
    const day = new Date("2026-12-10T00:00:00Z");
    const at = new Date(day.getTime() + 3 * 3600_000);
    const p = await project();
    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: {
        createdAt: at,
        subscribedAt: at,
        subscriptionStatus: "active",
        currentPeriodEnd: new Date(day.getTime() + 30 * DAY),
      },
    });
    const real = await incident(p, { createdAt: at });
    await incident(p, { fingerprint: "sample:x", seq: 2, createdAt: at });
    await incident(p, { fingerprint: "older", seq: 3, createdAt: new Date(day.getTime() - DAY) });
    await fix(
      { prNumber: 1, status: "merged", mergedAt: at, outcome: "verified", outcomeAt: at },
      real.id,
    );
    await prisma.activity.create({
      data: { incidentId: real.id, type: "pr.opened", message: "x", createdAt: at },
    });
    env.HOSTED = true;
    const t = await dailyTotals(day, new Date(day.getTime() + DAY + 60_000));
    expect(t).toMatchObject({
      workspaces: 1,
      paidWorkspaces: 1,
      mrrCents: 2900,
      activeWorkspaces: 1,
      newWorkspaces: 1,
      firstPayments: 1,
      incidents: 1,
      fixesOpened: 1,
      fixesMerged: 1,
      fixesVerified: 1,
      fixesRecurred: 0,
    });
  });

  test("groups workspaces into sign-up and first-payment weeks, leaving this week out", async () => {
    const now = new Date("2026-12-16T10:00:00Z"); // a Wednesday
    const lastWeek = new Date("2026-12-08T10:00:00Z");
    const p = await project();
    await prisma.workspace.update({
      where: { id: p.workspaceId },
      data: { createdAt: lastWeek, subscribedAt: lastWeek, subscriptionStatus: "canceled" },
    });
    await incident(p, { createdAt: new Date("2026-12-12T10:00:00Z") });
    const fresh = await project();
    await prisma.workspace.update({ where: { id: fresh.workspaceId }, data: { createdAt: now } });
    const rows = await weeklyCohorts(now);
    expect(rows).toHaveLength(2);
    for (const kind of ["signup", "paid"]) {
      expect(rows.find((r) => r.kind === kind)).toMatchObject({
        cohortWeek: new Date("2026-12-07T00:00:00Z"),
        weekOf: utcWeek(now),
        workspaces: 1,
        paid: 0,
        active: 1,
      });
    }
  });

  test("writes once per day and week, and nothing when self-hosted", async () => {
    await project();
    const now = new Date("2026-12-16T10:00:00Z");
    await recordDailyTotals(now);
    expect(await prisma.dailyTotal.count()).toBe(0);
    env.HOSTED = true;
    await Promise.all([recordDailyTotals(now), recordDailyTotals(now), recordDailyTotals(now)]);
    await recordDailyTotals(new Date(now.getTime() + 3600_000));
    expect(await prisma.dailyTotal.count()).toBe(1);
    expect((await prisma.dailyTotal.findFirstOrThrow()).day).toEqual(
      new Date("2026-12-15T00:00:00Z"),
    );
    await recordDailyTotals(new Date(now.getTime() + DAY));
    expect(await prisma.dailyTotal.count()).toBe(2);
  });
});
