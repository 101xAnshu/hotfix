import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type Project, prisma } from "@hotfix/db";
import { MAX_EVENTS_PER_INCIDENT } from "@hotfix/shared";
import { fingerprint, type NormalizedEvent } from "@hotfix/shared/logs";
import { env } from "../../src/config/env";
import { ingestEvents } from "../../src/modules/ingest/ingest.service";
import { HOSTED_LIMITS } from "../../src/modules/quotas/quotas";
import { fix, incident, jobs, project, race, resetDb } from "./harness";

const names = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
const start = Date.now() - 60 * 60_000;

/** The nth event of a batch: `error` picks the incident, `seconds` when it happened. */
function event(
  error: number,
  seconds: number,
  overrides: Partial<NormalizedEvent> = {},
): NormalizedEvent {
  return {
    source: "http",
    level: "error",
    errorType: null,
    message: `lost ${names[error]}`,
    stack: null,
    frames: [],
    environment: null,
    release: null,
    service: null,
    url: null,
    occurredAt: new Date(start + seconds * 1000),
    metadata: { seconds },
    ...overrides,
  };
}

const known = (p: Project, error: number, overrides: Parameters<typeof incident>[1] = {}) =>
  incident(p, {
    seq: error + 101,
    fingerprint: fingerprint(event(error, 0)),
    firstSeenAt: new Date(start),
    lastSeenAt: new Date(start),
    ...overrides,
  });

const stored = async (incidentId: string) =>
  (await prisma.event.findMany({ where: { incidentId }, orderBy: { occurredAt: "asc" } })).map(
    (e) => (e.occurredAt.getTime() - start) / 1000,
  );

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe.skipIf(!process.env.TEST_DATABASE_URL)("batches of events", () => {
  beforeEach(resetDb);
  afterEach(() => {
    env.HOSTED = false;
  });

  test("counts, times, environment and response match events sent one at a time", async () => {
    const p = await project();
    const a = await known(p, 0, { occurrences: 3, environment: "staging" });
    const b = await known(p, 1, { status: "ignored" });
    const result = await ingestEvents(p, [
      event(1, 5),
      event(0, 9, { environment: "production" }),
      event(0, -30),
      event(1, 7),
      event(0, 4),
      event(0, 1, { level: "warning" }),
    ]);
    expect(result).toMatchObject({ accepted: 5, ignored: 1 });
    expect(result.incidents.map((i) => [i.id, i.isNew])).toEqual([
      [b.id, false],
      [a.id, false],
    ]);
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({
      occurrences: 6,
      environment: "production",
      firstSeenAt: a.firstSeenAt,
      lastSeenAt: new Date(start + 9000),
    });
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({
      occurrences: 3,
      status: "ignored",
      lastSeenAt: new Date(start + 7000),
    });
    expect(await stored(a.id)).toEqual([-30, 4, 9]);
    expect(await jobs()).toEqual([]);
  });

  test("events are listed in the order they were sent", async () => {
    const p = await project();
    await known(p, 0);
    await known(p, 1, { status: "resolved", resolvedAt: new Date() });
    // Known, reopened and new errors, over more than one group and with times going backwards.
    const batch = range(1, 120).map((s) => event(s % 40 === 0 ? (s / 40) % 3 : s % 2, -s));
    await ingestEvents(p, batch);
    const events = await prisma.event.findMany({ orderBy: { receivedAt: "asc" } });
    const sent = events.map((e) => (e.metadata as { seconds: number }).seconds);
    expect(sent.length).toBeGreaterThan(100);
    expect(sent).toEqual(sent.toSorted((a, b) => b - a));
    expect(new Set(events.map((e) => e.receivedAt.getTime())).size).toBe(events.length);
  });

  test("events after the last trim stay until the next one", async () => {
    const p = await project();
    const row = await known(p, 0, { occurrences: 10 });
    await ingestEvents(
      p,
      range(1, 80).map((s) => event(0, s)),
    );
    // 90 occurrences: trimmed at 75 (65 events in, the newest 50 kept), then 15 more.
    expect(await stored(row.id)).toEqual(range(65 - MAX_EVENTS_PER_INCIDENT + 1, 80));
  });

  test("a resolved incident reopens once, in the middle of a batch", async () => {
    const p = await project(true);
    const open = await known(p, 0);
    const resolved = await known(p, 1, { status: "resolved", resolvedAt: new Date() });
    await ingestEvents(p, [event(0, 1), event(0, 2), event(1, 3), event(1, 4), event(0, 5)]);
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: open.id } })).toMatchObject({
      occurrences: 4,
    });
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: resolved.id } })).toMatchObject({
      status: "open",
      resolvedAt: null,
      occurrences: 3,
    });
    expect(await jobs()).toEqual([
      { type: "analyze_incident", payload: { incidentId: resolved.id } },
    ]);
  });

  test("a merged fix is still judged against each event", async () => {
    const p = await project();
    const row = await known(p, 0, { stage: "merged" });
    const deployedAt = new Date(start + 10_000);
    await prisma.deploy.create({ data: { projectId: p.id, release: "new", at: deployedAt } });
    await prisma.deploy.create({
      data: { projectId: p.id, release: "old", at: new Date(start - 60_000) },
    });
    const merged = await fix(
      { status: "merged", mergedAt: new Date(start), mergeSha: "abc", deployedAt },
      row.id,
    );
    const old = (s: number) => event(0, s, { release: "old" });
    await ingestEvents(p, [old(11), old(12)]);
    expect(await prisma.fix.findUniqueOrThrow({ where: { id: merged.id } })).toMatchObject({
      outcome: null,
    });
    await ingestEvents(p, [old(13), event(0, 14, { release: "new" }), old(15), old(16)]);
    expect(await prisma.fix.findUniqueOrThrow({ where: { id: merged.id } })).toMatchObject({
      outcome: "recurred",
    });
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      occurrences: 7,
    });
    expect(await jobs()).toEqual([
      { type: "notify", payload: { incidentId: row.id, kind: "recurred" } },
    ]);
  });

  test("a rejected event keeps the ones before it and none after", async () => {
    const p = await project();
    const a = await known(p, 0);
    const b = await known(p, 1);
    const batch = [event(0, 1), event(1, 2), event(0, 3, { service: "\0" }), event(1, 4)];
    await expect(ingestEvents(p, batch)).rejects.toThrow();
    expect(await stored(a.id)).toEqual([1]);
    expect(await stored(b.id)).toEqual([2]);
    const rows = await prisma.incident.findMany({ select: { occurrences: true } });
    expect(rows).toEqual([{ occurrences: 2 }, { occurrences: 2 }]);
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: p.id } })).lastEventAt,
    ).toBeNull();
  });

  /** Rejects events stored more than one per statement, or any event as its transaction commits. */
  async function rejecting(when: "together" | "commit", run: () => Promise<void>) {
    await prisma.$executeRaw`
      CREATE FUNCTION reject_events() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_LEVEL = 'ROW' OR (SELECT count(*) FROM added) > 1 THEN
          RAISE EXCEPTION 'rejected' USING ERRCODE = 'deadlock_detected';
        END IF;
        RETURN NULL;
      END $$`;
    if (when === "together")
      await prisma.$executeRaw`
        CREATE TRIGGER reject_events AFTER INSERT ON "Event" REFERENCING NEW TABLE AS added
        FOR EACH STATEMENT EXECUTE FUNCTION reject_events()`;
    else
      await prisma.$executeRaw`
        CREATE CONSTRAINT TRIGGER reject_events AFTER INSERT ON "Event"
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reject_events()`;
    try {
      await run();
    } finally {
      await prisma.$executeRaw`DROP FUNCTION reject_events() CASCADE`;
    }
  }

  test("a batch that can't be stored together is stored one event at a time", async () => {
    const p = await project();
    const row = await known(p, 0);
    await rejecting("together", async () => {
      const result = await ingestEvents(p, [event(0, 1), event(0, 2), event(0, 3)]);
      expect(result).toMatchObject({ accepted: 3, ignored: 0 });
    });
    expect(await stored(row.id)).toEqual([1, 2, 3]);
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      occurrences: 4,
    });
  });

  test("a failed commit is reported and leaves nothing behind", async () => {
    const p = await project();
    const row = await known(p, 0);
    await rejecting("commit", async () => {
      await expect(ingestEvents(p, [event(0, 1), event(0, 2)])).rejects.toThrow();
    });
    expect(await stored(row.id)).toEqual([]);
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      occurrences: 1,
    });
  });

  test("past the daily limit, new errors are ignored and known ones still count", async () => {
    const p = await project();
    env.HOSTED = true;
    await prisma.usageCounter.create({
      data: {
        workspaceId: p.workspaceId,
        kind: "incidents",
        day: new Date(new Date().toISOString().slice(0, 10)),
        count: HOSTED_LIMITS.incidentsPerDay - 1,
      },
    });
    const row = await known(p, 5, { seq: 99 });
    const batch = [0, 1, 0, 5, 1, 0, 5, 1].map((error, i) => event(error, i));
    const result = await ingestEvents(p, batch);
    expect(result).toMatchObject({ accepted: 5, ignored: 3 });
    expect(await prisma.incident.count()).toBe(2);
    expect(await stored(row.id)).toEqual([3, 6]);
    const usage = await prisma.usageCounter.findFirstOrThrow();
    expect(usage.count).toBe(HOSTED_LIMITS.incidentsPerDay);
  });

  race("concurrent batches in opposite orders count every event", async () => {
    const [p, other] = [await project(), await project()];
    for (const q of [p, other]) for (const error of [0, 1, 2]) await known(q, error);
    const batch = range(1, 60).map((s) => event(s % 6, s));
    const results = await Promise.all(
      range(0, 7).map((i) =>
        ingestEvents(
          i < 6 ? p : other,
          (i % 2 ? batch : batch.toReversed()).map((e) => ({ ...e })),
        ),
      ),
    );
    expect(results.every((r) => r.accepted === 60 && r.ignored === 0)).toBe(true);
    for (const [q, requests] of [
      [p, 6],
      [other, 2],
    ] as const) {
      const rows = await prisma.incident.findMany({
        where: { projectId: q.id },
        orderBy: { seq: "asc" },
        include: { activities: true },
      });
      expect(rows).toHaveLength(6);
      // The three known incidents started at one occurrence.
      expect(rows.map((r) => r.occurrences).sort((x, y) => x - y)).toEqual([
        ...new Array(3).fill(requests * 10),
        ...new Array(3).fill(requests * 10 + 1),
      ]);
      const created = rows
        .flatMap((r) => r.activities)
        .filter((x) => x.type === "incident.created");
      expect(created).toHaveLength(3);
      const { incidentSeq } = await prisma.workspace.findUniqueOrThrow({
        where: { id: q.workspaceId },
      });
      expect(incidentSeq).toBe(3);
    }
    expect(await prisma.job.count()).toBe(6);
  });
});
