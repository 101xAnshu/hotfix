import { beforeEach, describe, expect, test } from "bun:test";
import { connect, createServer } from "node:net";
import { resolve } from "node:path";
import { prisma } from "@hotfix/db";
import type { RequestSample } from "@hotfix/shared/logs";
import { recordSamples } from "../../src/modules/metrics/metrics.service";
import { project, race, resetDb } from "./harness";

const minute = () => new Date(Math.floor(Date.now() / 60_000) * 60_000 - 60_000);

function sample(route: string, at: Date, durationMs: number | null = 10, status = 200) {
  return { route, at, durationMs, status } satisfies RequestSample;
}

const rows = (projectId: string) =>
  prisma.routeMetric.findMany({
    where: { projectId },
    select: {
      route: true,
      minute: true,
      requests: true,
      errors5xx: true,
      timed: true,
      latency: true,
    },
    orderBy: [{ route: "asc" }, { minute: "asc" }],
  });

describe.skipIf(!process.env.TEST_DATABASE_URL)("recording request samples", () => {
  beforeEach(resetDb);

  test("a batch adds to existing rows, creates new ones and keeps minutes in UTC", async () => {
    const [p, other] = [await project(), await project()];
    const at = minute();
    const earlier = new Date(at.getTime() - 60_000);
    await recordSamples(p.id, [sample("/a", at), sample("/a", at, 60, 503)]);
    await recordSamples(other.id, [sample("/a", at)]);
    await recordSamples(p.id, [
      sample("/b", at, null),
      sample("/a", at, 99_999, 500),
      sample("/a", earlier),
    ]);
    const latency = (...counts: number[]) => [...counts, ...new Array(10).fill(0)].slice(0, 10);
    expect(await rows(p.id)).toEqual([
      { route: "/a", minute: earlier, requests: 1, errors5xx: 0, timed: 1, latency: latency(1) },
      {
        route: "/a",
        minute: at,
        requests: 3,
        errors5xx: 2,
        timed: 3,
        latency: [...latency(1, 1).slice(0, 9), 1],
      },
      { route: "/b", minute: at, requests: 1, errors5xx: 0, timed: 0, latency: latency() },
    ]);
    expect(await rows(other.id)).toHaveLength(1);
  });

  test("only the first 200 routes of a batch are recorded", async () => {
    const p = await project();
    const at = minute();
    await recordSamples(
      p.id,
      Array.from({ length: 250 }, (_, i) => sample(`/r/${String(249 - i).padStart(3, "0")}`, at)),
    );
    const stored = await rows(p.id);
    expect(stored).toHaveLength(200);
    expect(stored[0]!.route).toBe("/r/050");
  });

  test("a row the database rejects only loses itself", async () => {
    const p = await project();
    const at = minute();
    await recordSamples(p.id, [sample("/full", at), sample("/ok", at)]);
    await prisma.routeMetric.updateMany({
      where: { route: "/full" },
      data: { requests: 2_147_483_647 },
    });
    await recordSamples(p.id, [
      sample("/bad\0", at),
      sample("/ok", at),
      sample("/full", at),
      sample("/new", at),
    ]);
    expect((await rows(p.id)).map((r) => [r.route, r.requests])).toEqual([
      ["/full", 2_147_483_647],
      ["/new", 1],
      ["/ok", 2],
    ]);
  });

  test("routes cut in the middle of a character are stored together", async () => {
    const p = await project();
    const at = minute();
    await recordSamples(p.id, [sample("/a\ud800", at), sample("/a\udc00", at), sample("/b", at)]);
    expect((await rows(p.id)).map((r) => [r.route, r.requests])).toEqual([
      ["/a\ufffd", 2],
      ["/b", 1],
    ]);
  });

  /** Records one sample for /a and /b from a process whose database is at `port`; returns its log. */
  async function recordThrough(port: number, projectId: string) {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.host = `127.0.0.1:${port}`;
    const child = Bun.spawn(
      [
        process.execPath,
        "-e",
        `const { recordSamples } = await import("./src/modules/metrics/metrics.service");
         const at = new Date(${minute().getTime()});
         const samples = ["/a", "/b"].map((route) => ({ route, at, durationMs: 1, status: 200 }));
         await recordSamples("${projectId}", samples);
         process.exit(0);`,
      ],
      {
        cwd: resolve(import.meta.dir, "../.."),
        env: { ...process.env, DATABASE_URL: url.href },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [out, err] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect(await child.exited).toBe(0);
    return out + err;
  }
  const failures = (log: string) => log.split("could not record route metrics").length - 1;

  test("a batch whose reply was lost after it was stored isn't written again", async () => {
    const p = await project();
    const target = new URL(process.env.TEST_DATABASE_URL!);
    let cut = 0;
    const proxy = createServer((client) => {
      const server = connect(Number(target.port || 5432), target.hostname);
      let writing = false;
      client.on("data", (data) => {
        writing ||= data.includes('INSERT INTO "RouteMetric"');
        server.write(data);
      });
      server.on("data", (data) => {
        // Postgres confirms the insert, but the client only sees the connection reset.
        if (writing && data.includes("INSERT 0 ")) {
          cut++;
          client.resetAndDestroy();
        } else client.write(data);
      });
      client.on("error", () => {});
      client.on("close", () => server.destroy());
      server.on("error", () => client.destroy());
    });
    await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
    try {
      const { port } = proxy.address() as { port: number };
      expect(failures(await recordThrough(port, p.id))).toBe(1);
    } finally {
      proxy.close();
    }
    expect(cut).toBe(1);
    expect((await rows(p.id)).map((r) => [r.route, r.requests])).toEqual([
      ["/a", 1],
      ["/b", 1],
    ]);
  }, 20_000);

  test("a batch refused before it was sent is tried row by row", async () => {
    const p = await project();
    // Nothing listens on port 1, so each row is refused and reported by itself.
    const log = await recordThrough(1, p.id);
    expect(failures(log)).toBe(2);
    expect(log).toContain('"route":"/a"');
    expect(log).toContain('"route":"/b"');
  }, 20_000);

  race("concurrent batches in opposite orders lose nothing", async () => {
    const p = await project();
    const at = minute();
    const batch = Array.from({ length: 60 }, (_, i) => sample(`/r/${i}`, at));
    await Promise.all(
      Array.from({ length: 6 }, (_, i) => recordSamples(p.id, i % 2 ? batch : batch.toReversed())),
    );
    const stored = await rows(p.id);
    expect(stored).toHaveLength(60);
    expect(stored.every((r) => r.requests === 6 && r.timed === 6 && r.latency[0] === 6)).toBe(true);
  });
});
