import { beforeEach, describe, expect, test } from "bun:test";
import { type Project, prisma } from "@hotfix/db";
import { fingerprint, type NormalizedEvent } from "@hotfix/shared/logs";
import { Client } from "pg";
import { ingestEvents } from "../../src/modules/ingest/ingest.service";
import { claimNextJob, enqueue } from "../../src/modules/jobs/queue";
import { onIncidentLookup, project, resetDb } from "./harness";

const letters = "abcdefghijklmnopqrstuvwxyz";
/** Letters only: numbers are left out when errors are grouped. */
const name = (n: number) => `${letters[Math.floor(n / 26) % 26]}${letters[n % 26]}`;
const event = (message: string): NormalizedEvent => ({
  source: "http",
  level: "error",
  errorType: null,
  message,
  stack: null,
  frames: [],
  environment: null,
  release: null,
  service: null,
  url: null,
  occurredAt: new Date(),
  metadata: {},
});

/**
 * Locks a workspace's row in a session of its own. Every new incident takes its number from that
 * row, so requests that open one there are stuck in their transaction until the lock is released.
 */
async function lockWorkspace(id: string) {
  const session = new Client({ connectionString: process.env.DATABASE_URL });
  await session.connect();
  await session.query("BEGIN");
  await session.query('SELECT id FROM "Workspace" WHERE id = $1 FOR UPDATE', [id]);
  return {
    /**
     * Sessions waiting for this one, directly or behind another that does. Not read from
     * pg_stat_activity, which stays the same for a whole transaction.
     */
    async stuck(): Promise<number> {
      const { rows } = await session.query(`
        WITH RECURSIVE stuck(pid) AS (
          SELECT pg_backend_pid()
          UNION
          SELECT l.pid FROM pg_locks l JOIN stuck s ON s.pid = ANY(pg_blocking_pids(l.pid))
           WHERE NOT l.granted
        )
        SELECT count(*)::int - 1 AS n FROM stuck`);
      return rows[0].n;
    },
    release: () => session.query("ROLLBACK"),
    end: () => session.end(),
  };
}

async function until(ok: () => Promise<boolean>) {
  while (!(await ok())) await Bun.sleep(5);
}

describe.skipIf(!process.env.TEST_DATABASE_URL)("an error storm", () => {
  /** Requests started by the test, settled before the next one whatever happens. */
  let requests: Promise<unknown>[];
  const ingest = (p: Project, events: NormalizedEvent[]) => {
    const request = ingestEvents(p, events);
    requests.push(request);
    return request;
  };
  beforeEach(async () => {
    await resetDb();
    requests = [];
  });

  test("on one workspace leaves connections for the worker and for other workspaces", async () => {
    const a = await project();
    const b = await project();
    const job = await enqueue("notify", { incidentId: "i", kind: "test" });
    // A request with one event looks its incident up as soon as it gets a turn.
    const looks: (string | undefined)[] = [];
    const restore = onIncidentLookup((_, q) => {
      looks.push(q.where.projectId_fingerprint?.projectId);
    });
    const looked = (p: Project) => looks.filter((id) => id === p.id).length;
    const lock = await lockWorkspace(a.workspaceId);
    try {
      const storm = Array.from({ length: 30 }, (_, i) => ingest(a, [event(`storm ${name(i)}`)]));
      await until(async () => (await lock.stuck()) >= 4);
      expect(looked(a)).toBe(4);
      expect((await claimNextJob("worker#0"))?.id).toBe(job.id);

      const other = ingest(b, [event("other")]);
      await Bun.sleep(0);
      expect(looked(b)).toBe(1);
      expect(await other).toMatchObject({ accepted: 1, incidents: [{ isNew: true }] });
      // Committed while the storm is still stuck.
      expect(await prisma.incident.groupBy({ by: ["projectId"], _count: true })).toEqual([
        { projectId: b.id, _count: 1 },
      ]);
      expect(await lock.stuck()).toBe(4);

      await lock.release();
      for (const result of await Promise.all(storm))
        expect(result).toMatchObject({ accepted: 1, incidents: [{ isNew: true }] });
      expect(await prisma.incident.count({ where: { projectId: a.id } })).toBe(30);
    } finally {
      await lock.release();
      await Promise.allSettled(requests);
      await lock.end();
      restore();
    }
  });

  test("large requests let a waiting one in between their batches", async () => {
    const p = await project();
    await ingest(p, [event("known")]);
    const small = fingerprint(event("small"));
    const started: string[] = [];
    let open = () => {};
    const held = new Promise<void>((resolve) => {
      open = resolve;
    });
    // A batch of several events first looks up which are known, a single event looks up its own.
    const restore = onIncidentLookup((method, q) => {
      if (method === "findMany") {
        started.push("large");
        return held;
      }
      if (q.where.projectId_fingerprint?.fingerprint === small) started.push("small");
    });
    try {
      // Two batches each: 100 events and 2.
      const large = Array.from({ length: 4 }, () =>
        ingest(
          p,
          Array.from({ length: 102 }, () => event("known")),
        ),
      );
      const waiting = ingest(p, [event("small")]);
      await Bun.sleep(0);
      expect(started).toEqual(["large", "large", "large", "large"]);
      open();
      await Promise.all([...large, waiting]);
      expect(started.indexOf("small")).toBe(4);
      expect(started).toHaveLength(9);
      expect(await prisma.incident.count()).toBe(2);
    } finally {
      open();
      await Promise.allSettled(requests);
      restore();
    }
  });
});
