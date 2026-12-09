import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { prisma } from "@hotfix/db";
import { env } from "../../src/config/env";
import { heartbeatProps, telemetryHeartbeat, telemetryMode } from "../../src/lib/telemetry";
import { fix, incident, project, resetDb } from "./harness";

const saved = { NODE_ENV: env.NODE_ENV, HOSTED: env.HOSTED };
const FLAGS = ["HOTFIX_TELEMETRY_DISABLED", "DO_NOT_TRACK", "HOTFIX_TELEMETRY_DEBUG"];

describe.skipIf(!process.env.TEST_DATABASE_URL)("self-hosted telemetry", () => {
  beforeEach(async () => {
    await resetDb();
    env.NODE_ENV = "production";
    env.HOSTED = false;
    for (const f of FLAGS) delete process.env[f];
    process.env.HOTFIX_TELEMETRY_DEBUG = "1";
  });
  afterEach(() => {
    Object.assign(env, saved);
    for (const f of FLAGS) delete process.env[f];
  });

  test("is off on the hosted instance, outside production, and when turned off", () => {
    expect(telemetryMode()).toBe("debug");
    env.HOSTED = true;
    expect(telemetryMode()).toBe("off");
    env.HOSTED = false;
    env.NODE_ENV = "development";
    expect(telemetryMode()).toBe("off");
    env.NODE_ENV = "production";
    process.env.DO_NOT_TRACK = "1";
    expect(telemetryMode()).toBe("off");
    delete process.env.DO_NOT_TRACK;
    process.env.HOTFIX_TELEMETRY_DISABLED = "true";
    expect(telemetryMode()).toBe("off");
    process.env.HOTFIX_TELEMETRY_DISABLED = "0";
    delete process.env.HOTFIX_TELEMETRY_DEBUG;
    expect(telemetryMode()).toBe("on");
  });

  test("sends one heartbeat a day per install, and debug mode never calls out", async () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    const day = new Date("2026-12-10T12:00:00Z");
    await telemetryHeartbeat(day);
    await Promise.all([telemetryHeartbeat(day), telemetryHeartbeat(day)]);
    const row = await prisma.instance.findUniqueOrThrow({ where: { id: "default" } });
    expect(row.lastHeartbeatAt).toEqual(day);
    await telemetryHeartbeat(new Date(day.getTime() + 23 * 3600_000));
    expect(
      (await prisma.instance.findUniqueOrThrow({ where: { id: "default" } })).lastHeartbeatAt,
    ).toEqual(day);
    const next = new Date(day.getTime() + 25 * 3600_000);
    await telemetryHeartbeat(next);
    const after = await prisma.instance.findUniqueOrThrow({ where: { id: "default" } });
    expect(after.lastHeartbeatAt).toEqual(next);
    expect(after.telemetryId).toBe(row.telemetryId);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test("counts only real incidents and fixes from the last week", async () => {
    const p = await project();
    const real = await incident(p);
    const sample = await incident(p, { fingerprint: "sample:test", seq: 2 });
    await fix({ prNumber: 1, status: "merged", mergedAt: new Date() }, real.id);
    await fix({ prNumber: 2, status: "merged", mergedAt: new Date() }, sample.id);
    const props = await heartbeatProps();
    expect(props).toMatchObject({
      projects: 1,
      incidents_7d: 1,
      fixes_opened_7d: 1,
      fixes_merged_7d: 1,
      fixes_verified_7d: 0,
    });
    // Nothing that names anyone or anything.
    expect(Object.values(props).every((v) => typeof v === "number")).toBe(true);
  });
});
