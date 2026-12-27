import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { type Prisma, prisma } from "@hotfix/db";
import { Client } from "pg";
import { env } from "../../src/config/env";
import * as queue from "../../src/modules/jobs/queue";
import { getJobHandler, registerJobHandler } from "../../src/modules/jobs/registry";
import { createWakeup } from "../../src/modules/jobs/wakeup";
import { startWorker } from "../../src/modules/jobs/worker";
import { resetDb } from "./harness";

const { claimNextJob, enqueue, JOB_CHANNEL, nextJobDelay, recoverStaleJobs, releaseJobs } = queue;
const url = process.env.TEST_DATABASE_URL ?? "";
const payload = (incidentId: string) => ({ incidentId, kind: "test" as const });

/** Waits for a condition. A condition that never holds fails by the test's own timeout. */
async function until(ok: () => boolean | Promise<boolean>) {
  while (!(await ok())) await Bun.sleep(10);
}
const listeners = async () =>
  (
    await prisma.$queryRaw<{ pid: number }[]>`
      SELECT pid FROM pg_stat_activity
       WHERE datname = current_database() AND query ILIKE 'listen %'`
  ).map((r) => r.pid);

/** A TCP proxy in front of Postgres that can go quiet without closing the connection. */
function gate(target: URL) {
  let open = true;
  const links = new Set<{ end(): void }>();
  const server = Bun.listen<{ up?: Bun.Socket<unknown>; early: Buffer[] }>({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open(socket) {
        socket.data = { early: [] };
        links.add(socket);
        void Bun.connect({
          hostname: target.hostname,
          port: Number(target.port || 5432),
          socket: {
            data: (_up, chunk) => {
              if (open) socket.write(chunk);
            },
            close: () => void socket.end(),
          },
        }).then((up) => {
          socket.data.up = up;
          for (const chunk of socket.data.early) up.write(chunk);
        });
      },
      data(socket, chunk) {
        if (socket.data.up) socket.data.up.write(chunk);
        else socket.data.early.push(Buffer.from(chunk));
      },
      close(socket) {
        links.delete(socket);
        socket.data.up?.end();
      },
    },
  });
  const through = new URL(target);
  through.hostname = "127.0.0.1";
  through.port = String(server.port);
  return {
    url: through.href,
    /** The connection stays up but nothing arrives, like a dead NAT entry or a pooler. */
    mute: () => {
      open = false;
    },
    stop: () => server.stop(true),
  };
}

describe.skipIf(!url)("job notifications", () => {
  let listener: Client;
  let heard: number;
  beforeEach(async () => {
    await resetDb();
    heard = 0;
    listener = new Client(url);
    listener.on("notification", () => heard++);
    await listener.connect();
    await listener.query(`LISTEN ${JOB_CHANNEL}`);
  });
  afterEach(() => listener.end());
  /** Notifications arrive in commit order, so once this one is here all earlier ones are too. */
  const settled = async () => {
    const before = heard;
    await prisma.$executeRaw`SELECT pg_notify(${JOB_CHANNEL}, 'last')`;
    await until(() => heard > before);
    let seen = heard;
    await Bun.sleep(50);
    while (seen !== heard) {
      seen = heard;
      await Bun.sleep(50);
    }
    return heard - 1;
  };

  test("a transaction notifies once, on commit, and never on rollback", async () => {
    await prisma.$transaction(async (tx) => {
      await enqueue("notify", payload("a"), { db: tx });
      await enqueue("notify", payload("b"), { db: tx });
      expect(await settled()).toBe(0);
    });
    await until(() => heard >= 2);
    expect(heard).toBe(2);
    await prisma
      .$transaction(async (tx) => {
        await enqueue("notify", payload("c"), { db: tx });
        throw new Error("rolled back");
      })
      .catch(() => {});
    expect(await settled()).toBe(2);
    expect(await prisma.job.count()).toBe(2);
  });

  test("delayed, handed-back and recovered jobs notify too", async () => {
    await enqueue("notify", payload("later"), { delayMs: 60_000 });
    expect(await settled()).toBe(1);
    heard = 0;
    await enqueue("notify", payload("now"));
    expect(await settled()).toBe(1);
    heard = 0;
    await claimNextJob("w#0");
    expect(await releaseJobs("w")).toBe(1);
    await until(() => heard === 1);
    expect(await releaseJobs("w")).toBe(0);
    expect(await settled()).toBe(1);
    heard = 0;
    await prisma.job.updateMany({
      data: { status: "running", lockedAt: new Date(0), lockedBy: "gone" },
    });
    expect(await recoverStaleJobs()).toBe(2);
    expect(await settled()).toBe(1);
  });

  test("a committed job is returned even when the notification can't be sent", async () => {
    const send = spyOn(prisma, "$executeRawUnsafe").mockImplementation((() =>
      Promise.reject(new Error("connection lost"))) as never);
    try {
      expect((await enqueue("notify", payload("a"))).status).toBe("queued");
    } finally {
      send.mockRestore();
    }
    expect(await prisma.job.count()).toBe(1);
  });

  test("a transaction commits its job for a role that can't call pg_notify", async () => {
    await prisma.$executeRawUnsafe(`DO $$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hotfix_no_notify') THEN
        CREATE ROLE hotfix_no_notify; END IF; END $$`);
    const as = (tx: Prisma.TransactionClient) =>
      tx.$executeRawUnsafe("SET LOCAL ROLE hotfix_no_notify");
    try {
      await prisma.$executeRawUnsafe('GRANT SELECT, INSERT ON "Job" TO hotfix_no_notify');
      await prisma.$executeRawUnsafe(
        "REVOKE EXECUTE ON FUNCTION pg_notify(text, text) FROM PUBLIC",
      );
      const denied = await prisma
        .$transaction(async (tx) => {
          await as(tx);
          await tx.$executeRaw`SELECT pg_notify('x', '')`;
        })
        .then(
          () => false,
          () => true,
        );
      expect(denied).toBe(true);
      await prisma.$transaction(async (tx) => {
        await as(tx);
        await enqueue("notify", payload("a"), { db: tx });
      });
    } finally {
      await prisma.$executeRawUnsafe("GRANT EXECUTE ON FUNCTION pg_notify(text, text) TO PUBLIC");
      await prisma.$executeRawUnsafe('REVOKE ALL ON "Job" FROM hotfix_no_notify');
      await prisma.$executeRawUnsafe("DROP ROLE hotfix_no_notify");
    }
    expect(await prisma.job.count()).toBe(1);
    expect(await settled()).toBe(1);
  });

  test("the next due time ignores finished jobs", async () => {
    expect(await nextJobDelay()).toBeNull();
    const job = await enqueue("notify", payload("a"), { delayMs: 60_000 });
    const delay = (await nextJobDelay())!;
    expect(delay).toBeGreaterThan(0);
    expect(delay).toBeLessThanOrEqual(60_000);
    await prisma.job.update({ where: { id: job.id }, data: { runAt: new Date(0) } });
    expect((await nextJobDelay())!).toBeLessThan(0);
    await prisma.job.update({ where: { id: job.id }, data: { status: "done" } });
    expect(await nextJobDelay()).toBeNull();
  });
});

describe.skipIf(!url)("idle workers", () => {
  const original = getJobHandler("notify")!;
  const slots = env.WORKER_CONCURRENCY;
  let ran: string[];
  let stops: (() => Promise<void>)[];
  beforeEach(async () => {
    await resetDb();
    ran = [];
    stops = [];
    registerJobHandler("notify", {
      run: async (p) => {
        ran.push(p.incidentId);
      },
    });
  });
  afterEach(async () => {
    env.WORKER_CONCURRENCY = slots;
    await Promise.all(stops.map((stop) => stop()));
    registerJobHandler("notify", original);
    await until(async () => (await listeners()).length === 0);
  });
  const start = async (n = 1) => {
    for (let i = 0; i < n; i++) stops.push(startWorker());
    await until(async () => (await listeners()).length === n);
  };

  test("a job committed between an empty look and going idle still wakes the slot", async () => {
    const wakeup = createWakeup("postgresql://nobody:x@127.0.0.1:1/none");
    try {
      // The slot looked and found nothing; the notification lands before it waits.
      wakeup.wake();
      expect(Bun.peek.status(wakeup.wait())).toBe("fulfilled");
      let woken = 0;
      const slot = wakeup.wait().then(() => woken++);
      const other = wakeup.wait().then(() => woken++);
      wakeup.wake();
      await slot;
      expect(woken).toBe(1);
      void wakeup.close();
      await other;
      await wakeup.wait();
    } finally {
      await wakeup.close();
    }
  });

  test("the same race against the database, for every slot", async () => {
    env.WORKER_CONCURRENCY = 1;
    const claim = queue.claimNextJob;
    let empties = 0;
    let raced = 0;
    const look = spyOn(queue, "claimNextJob").mockImplementation(async (id) => {
      const job = await claim(id);
      if (!job && empties++ % 2 === 0 && raced < 5) await enqueue("notify", payload(`r${raced++}`));
      return job;
    });
    try {
      await start();
      await until(() => ran.length === 5);
      expect(ran).toEqual(["r0", "r1", "r2", "r3", "r4"]);
    } finally {
      look.mockRestore();
    }
  }, 30_000);

  test("several replicas run every job of a burst exactly once, within their slots", async () => {
    let active = 0;
    let most = 0;
    registerJobHandler("notify", {
      run: async (p) => {
        most = Math.max(most, ++active);
        await Bun.sleep(5);
        ran.push(p.incidentId);
        active--;
      },
    });
    await start(3);
    const ids = Array.from({ length: 60 }, (_, i) => `j${i}`);
    await Promise.all(ids.map((id) => enqueue("notify", payload(id))));
    await until(async () => (await prisma.job.count({ where: { status: "done" } })) === 60);
    expect(ran.toSorted()).toEqual(ids.toSorted());
    expect(most).toBeLessThanOrEqual(3 * env.WORKER_CONCURRENCY);
  }, 30_000);

  test("a transaction's job runs only after it commits, a delayed one only once due", async () => {
    await start();
    await prisma.$transaction(async (tx) => {
      await enqueue("notify", payload("tx"), { db: tx });
      await enqueue("notify", payload("other"));
      await until(() => ran.length > 0);
      expect(ran).toEqual(["other"]);
    });
    await until(() => ran.length === 2);
    let startedAt = 0;
    registerJobHandler("notify", {
      run: async () => {
        startedAt = Date.now();
      },
    });
    const job = await enqueue("notify", payload("delayed"), { delayMs: 700 });
    await until(() => startedAt > 0);
    expect(startedAt).toBeGreaterThanOrEqual(job.runAt.getTime());
  }, 30_000);

  test("a killed listener reconnects and finds the jobs it wasn't told about", async () => {
    await start();
    const [before] = await listeners();
    await prisma.$executeRaw`SELECT pg_terminate_backend(${before}::int)`;
    // Written without a notification, as if it was sent while nobody was connected.
    await prisma.job.create({ data: { type: "notify", payload: payload("missed") } });
    await until(() => ran.includes("missed"));
    await until(async () => (await listeners()).some((pid) => pid !== before));
    expect(await listeners()).toHaveLength(1);
    await enqueue("notify", payload("after"));
    await until(() => ran.includes("after"));
  }, 30_000);

  test("a connection that listens but hears nothing falls back to polling", async () => {
    const link = gate(new URL(url));
    const wakeup = createWakeup(link.url, 100);
    try {
      await until(wakeup.listening);
      link.mute();
      await until(() => !wakeup.listening());
      // Polling: wakes keep coming with no notification.
      await wakeup.wait();
      await wakeup.wait();
    } finally {
      // Nobody answers the goodbye, so this also proves closing doesn't hang.
      await wakeup.close();
      link.stop();
    }
  }, 40_000);

  test("a database URL that can't be listened on means polling, not a crash", async () => {
    const bad = [
      "postgresql://nobody:x@127.0.0.1:1/none",
      "postgresql://nobody:x@127.0.0.1:port/none",
      "postgresql://nobody:%zz@127.0.0.1:1/none",
      "postgresql://nobody:x@127.0.0.1:1/none?sslrootcert=/missing.pem",
      "postgresql://nobody:x@127.0.0.1:1/none?sslmode=constructor",
      "not a url",
    ];
    await Promise.all(
      bad.map(async (target) => {
        const wakeup = createWakeup(target);
        await wakeup.wait();
        await wakeup.wait();
        expect(wakeup.listening()).toBe(false);
        await wakeup.close();
      }),
    );
  }, 30_000);

  test("stopping while the listener is still connecting doesn't hang", async () => {
    let asked = false;
    const silent = Bun.listen({
      hostname: "127.0.0.1",
      port: 0,
      socket: {
        data: () => {
          asked = true;
        },
      },
    });
    const wakeup = createWakeup(`postgresql://nobody:x@127.0.0.1:${silent.port}/none`);
    await until(() => asked);
    await wakeup.close();
    silent.stop(true);
  });

  test("stopping frees idle slots and closes the listening connections", async () => {
    await start(2);
    expect(await listeners()).toHaveLength(2);
    await Promise.all(stops.splice(0).map((stop) => stop()));
    await until(async () => (await listeners()).length === 0);
    await enqueue("notify", payload("left"));
    expect(ran).toEqual([]);
    expect(await prisma.job.count({ where: { status: "queued" } })).toBe(1);
  }, 30_000);
});
