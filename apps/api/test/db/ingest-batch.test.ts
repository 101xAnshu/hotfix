import { afterEach, beforeEach, describe, expect, setSystemTime, test } from "bun:test";
import { type Project, prisma } from "@hotfix/db";
import { MAX_EVENTS_PER_INCIDENT } from "@hotfix/shared";
import { fingerprint, type NormalizedEvent } from "@hotfix/shared/logs";
import { env } from "../../src/config/env";
import { ingestEvents } from "../../src/modules/ingest/ingest.service";
import { HOSTED_LIMITS } from "../../src/modules/quotas/quotas";
import { getAnalytics } from "../../src/modules/stats/analytics.service";
import { getOverview } from "../../src/modules/stats/stats.service";
import { fix, incident, jobs, onIncidentLookup, project, race, resetDb } from "./harness";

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

const pickIncident = (i: Awaited<ReturnType<typeof incident>>) => ({
  workspaceId: i.workspaceId,
  projectId: i.projectId,
  title: i.title,
  message: i.message,
});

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

  test("events keep the order they were sent in and are never dated ahead", async () => {
    const p = await project();
    await known(p, 0);
    await known(p, 1, { status: "resolved", resolvedAt: new Date() });
    // Known, reopened and new errors, over more than one group and with times going backwards.
    const batch = range(1, 120).map((s) => event(s % 40 === 0 ? (s / 40) % 3 : s % 2, -s));
    const before = Date.now();
    await ingestEvents(p, batch);
    const after = Date.now();
    const events = await prisma.event.findMany();
    const received = events
      .map((e) => [(e.metadata as { seconds: number }).seconds, e.receivedAt.getTime()] as const)
      .sort(([a], [b]) => b - a)
      .map(([, at]) => at);
    expect(received.length).toBeGreaterThan(100);
    expect(received).toEqual(received.toSorted((a, b) => a - b));
    expect(received[0]).toBeGreaterThanOrEqual(before);
    expect(received.at(-1)).toBeLessThanOrEqual(after);
  });

  for (const size of [2, 6, 12, 106]) {
    test(`the dashboard lists the newest of ${size} events in order`, async () => {
      const p = await project();
      await known(p, 0, { occurrences: 24 });
      await known(p, 1, { occurrences: 20 });
      await known(p, 2, { status: "resolved", resolvedAt: new Date() });
      // Known errors, which are stored together, and in larger batches a reopened and a new one.
      const error = (n: number) =>
        size > 6 && n === size - 5 ? 2 : size > 6 && n === size - 3 ? 3 : n % 2;
      const batch = range(1, size).map((n) =>
        event(error(n), n, { message: `lost ${names[error(n)]} ${n}` }),
      );
      await ingestEvents(p, batch);
      const { signals } = await getOverview(p.workspaceId);
      expect(signals.map((s) => s.message)).toEqual(
        batch
          .slice(-6)
          .reverse()
          .map((e) => e.message),
      );
    });
  }

  test("small groups stored within a few milliseconds are listed in order", async () => {
    const p = await project();
    await known(p, 0);
    await known(p, 1);
    // Repeated, because only a warm database is fast enough for the times to run into each other.
    for (let first = 1; first <= 20 * 6; first += 6) {
      const batch = range(first, first + 5).map((n) =>
        event(n % 2, n, { message: `lost ${names[n % 2]} ${n}` }),
      );
      await ingestEvents(p, batch);
      const { signals } = await getOverview(p.workspaceId);
      expect(signals.map((s) => s.message)).toEqual(batch.reverse().map((e) => e.message));
      // Tied times would leave the order to the query plan.
      const newest = await prisma.event.findMany({
        orderBy: { receivedAt: "desc" },
        take: signals.length,
      });
      expect(new Set(newest.map((e) => e.receivedAt.getTime())).size).toBe(6);
    }
  });

  test("a large body before midnight doesn't outrank or hide what follows it", async () => {
    const p = await project();
    const midnight = new Date();
    midnight.setUTCHours(24, 0, 0, 0);
    try {
      setSystemTime(new Date(midnight.getTime() - 2));
      const first = await ingestEvents(
        p,
        range(1, 3000).map((s) => event(0, s)),
      );
      expect(first.accepted).toBe(3000);
      const now = new Date(midnight.getTime() + 1);
      setSystemTime(now);
      await ingestEvents(p, [event(1, 0)]);
      setSystemTime(new Date(now.getTime() + 1));

      const overview = await getOverview(p.workspaceId);
      expect(overview.signals[0]!.message).toBe("lost bravo");
      expect(overview.lastEventAt).toBe(now.toISOString());
      const total = await prisma.event.count({ where: { projectId: p.id } });
      expect(total).toBe(MAX_EVENTS_PER_INCIDENT + 1);
      const analytics = await getAnalytics(p.workspaceId, "7d");
      expect(analytics.kpis.find((k) => k.key === "events")!.value).toBe(total);
      expect(analytics.projects.find((x) => x.id === p.id)!.events).toBe(total);
      expect(analytics.buckets.slice(-2).map((b) => b.events)).toEqual([total - 1, 1]);
    } finally {
      setSystemTime();
    }
  }, 30_000);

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

  test("events stored together keep every value they'd have if stored one at a time", async () => {
    const p = await project();
    const inc = await known(p, 0);
    const texts = [
      `quotes "'\\ and \\u0000 spelled out`,
      "tab\t line\r\n control \x01 \x7f \u2028",
      "emoji \u{1f600} \u00e9, cut in half \ud83d",
      '\udc00 {"json": [1]} $1 %s',
      "",
    ];
    const events = texts.map((text, i) =>
      event(0, i, {
        level: i % 2 ? "fatal" : "error",
        source: i % 2 ? "sentry" : "vercel",
        errorType: text,
        stack: i ? text : null,
        frames: [{ file: "/app/\u00e9.ts", line: i, column: 1, fn: `"${i}"`, inApp: true }],
        environment: text.replace(/\p{Surrogate}/gu, ""),
        release: text,
        service: text,
        url: text,
        occurredAt: new Date(start + i * 1000 + i),
        metadata: { i, nested: { 'k"\\': [1.5e300, 1e-7, null, true, {}, "\\u0000"] } },
      }),
    );
    // Each text has a fingerprint of its own: give them all a known incident.
    for (const e of events) {
      const fp = fingerprint(e);
      await prisma.incident.upsert({
        where: { projectId_fingerprint: { projectId: p.id, fingerprint: fp } },
        create: {
          ...pickIncident(inc),
          seq: 200 + e.occurredAt.getMilliseconds(),
          fingerprint: fp,
        },
        update: {},
      });
    }
    const rows = async () =>
      (await prisma.event.findMany({ orderBy: { occurredAt: "asc" } })).map(
        ({ id, receivedAt, ...rest }) => rest,
      );
    for (const e of events) await ingestEvents(p, [{ ...e }]);
    const alone = await rows();
    expect(alone).toHaveLength(texts.length);
    await prisma.event.deleteMany();
    const lookups: string[] = [];
    const restore = onIncidentLookup((method) => void lookups.push(method));
    try {
      await ingestEvents(p, events);
    } finally {
      restore();
    }
    // One for the batch. The fallback would look each event's incident up as well.
    expect(lookups).toEqual(["findMany"]);
    expect(await rows()).toEqual(alone);
  });

  test("a key Prisma leaves out is left out of events stored together too", async () => {
    const p = await project();
    // Parsed, as in a request: written as a literal, the key would set the prototype instead.
    const parsed = JSON.parse(
      '{"__proto__":{"a":1},"object":{"__proto__":"x","regular":1},"list":[{"__proto__":2}]}',
    );
    const frame = { file: "/app/a.ts", line: 1, column: 1, fn: "f", inApp: true };
    const events = [
      event(0, 1),
      event(0, 2, { metadata: parsed }),
      event(0, 3, { frames: [{ ...frame, ...parsed.object, extra: parsed }] }),
    ];
    await known(p, 0);
    await known(p, 1, { fingerprint: fingerprint(events[2]!) });
    const rows = async () =>
      (await prisma.event.findMany({ orderBy: { occurredAt: "asc" } })).map((e) =>
        JSON.stringify([e.message, e.frames, e.metadata]),
      );
    for (const e of events) await ingestEvents(p, [e]);
    const alone = await rows();
    expect(alone[1]).toContain('"object":{"regular":1}');
    await prisma.event.deleteMany();
    const lookups: string[] = [];
    const restore = onIncidentLookup((method) => void lookups.push(method));
    try {
      await ingestEvents(p, events);
    } finally {
      restore();
    }
    expect(lookups).toEqual(["findMany"]);
    expect(await rows()).toEqual(alone);
  });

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
