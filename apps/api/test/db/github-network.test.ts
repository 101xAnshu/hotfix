import { afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { prisma } from "@hotfix/db";
import { GithubClient } from "../../src/modules/github/github.client";
import { githubServer } from "../github-server";
import { fix, incident, jobs, project, resetDb } from "./harness";

describe.skipIf(!process.env.TEST_DATABASE_URL)("pull request sync over local HTTP", () => {
  let prSync: typeof import("../../src/modules/fixes/pr-sync");
  let server: ReturnType<typeof githubServer> | undefined;

  beforeAll(async () => {
    const original = { ...(await import("../../src/modules/github/github.app")) };
    mock.module("../../src/modules/github/github.app", () => ({
      ...original,
      githubForProject: async (p: { githubInstallationId: number }) =>
        new GithubClient(`installation-${p.githubInstallationId}`),
    }));
    prSync = await import("../../src/modules/fixes/pr-sync");
  });
  beforeEach(resetDb);
  afterEach(() => {
    server?.stop();
    server = undefined;
  });

  const numberOf = (path: string) => Number(path.match(/\/pulls\/(\d+)$/)?.[1]);
  const pull = (changes: object = {}) =>
    Response.json({ state: "open", merged: false, head: { sha: "aaaaaaa" }, ...changes });
  /** Open PRs numbered from `from`, each on its own incident, least recently checked first. */
  async function openPrs(count: number, from = 1, installationId = 1) {
    const p = await project();
    await prisma.project.update({
      where: { id: p.id },
      data: { githubInstallationId: installationId },
    });
    const rows = [];
    for (let i = 0; i < count; i++) {
      const row = await incident(p, { seq: i + 1, fingerprint: `fp${i}`, stage: "pr_open" });
      rows.push(await fix({ prNumber: from + i, headSha: "aaaaaaa", ciSha: "aaaaaaa" }, row.id));
      await prisma.fix.update({
        where: { id: rows[i]!.id },
        data: { updatedAt: new Date(1000 * (from + i)) },
      });
    }
    return rows;
  }
  const statuses = async () =>
    new Map(
      (await prisma.fix.findMany({ orderBy: { prNumber: "asc" } })).map((f) => [f.prNumber, f]),
    );

  test("reads each PR once, five at a time", async () => {
    await openPrs(10);
    server = githubServer(() => pull());
    server.holdUntil(5);
    const sync = prSync.syncOpenPullRequests();
    while (server.paths.length < 5) await Bun.sleep(1);
    server.holdUntil(1);
    await sync;
    expect(server.paths.map(numberOf).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 10 }, (_, i) => i + 1),
    );
    expect(server.maxOpen).toBe(5);
  });

  test("one PR's failure, close or new commit doesn't affect the others", async () => {
    const rows = await openPrs(8);
    const before = Date.now();
    server = githubServer((path) => {
      const n = numberOf(path);
      if (n === 2) return Response.json({ message: "Not Found" }, { status: 404 });
      if (n === 3) return pull({ state: "closed" });
      if (n === 5) return pull({ head: { sha: "bbbbbbb" } });
      if (n === 6) return Response.json({ message: "Must have access" }, { status: 403 });
      return pull();
    });
    await prSync.syncOpenPullRequests();
    const after = await statuses();
    expect([...after.values()].map((f) => f.status)).toEqual(
      rows.map((_, i) => (i === 2 ? "closed" : "pr_open")),
    );
    expect(after.get(5)).toMatchObject({ headSha: "bbbbbbb", ciStatus: "pending" });
    expect(after.get(4)).toMatchObject({ headSha: "aaaaaaa", ciStatus: "passed" });
    for (const f of after.values()) expect(f.updatedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: rows[4]!.id, headSha: "bbbbbbb" } },
    ]);
  });

  test("a head that moves during the pass is read when its turn comes", async () => {
    const rows = await openPrs(8);
    let moved = false;
    server = githubServer((path) => {
      const n = numberOf(path);
      if (n < 8) moved = true;
      return pull(n === 8 && moved ? { head: { sha: "ccccccc" } } : {});
    });
    await prSync.syncOpenPullRequests();
    expect((await statuses()).get(8)).toMatchObject({ headSha: "ccccccc", ciStatus: "pending" });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: rows[7]!.id, headSha: "ccccccc" } },
    ]);
  });

  test("PRs of one incident are read one after another, oldest check first", async () => {
    const [first] = await openPrs(1);
    for (const n of [2, 3]) {
      const row = await fix(
        { prNumber: n, headSha: "aaaaaaa", ciSha: "aaaaaaa" },
        first!.incidentId,
      );
      await prisma.fix.update({ where: { id: row.id }, data: { updatedAt: new Date(n * 1000) } });
    }
    server = githubServer(() => pull());
    await prSync.syncOpenPullRequests();
    expect(server.paths.map(numberOf)).toEqual([1, 2, 3]);
    expect(server.maxOpen).toBe(1);
  });

  test("a PR that is rate limited on every pass doesn't cost the others their turn", async () => {
    const [first] = await openPrs(1);
    // Two more on the same incident, and enough others that one pass can't take them all.
    for (const n of [2, 3]) {
      const row = await fix(
        { prNumber: n, headSha: "aaaaaaa", ciSha: "aaaaaaa" },
        first!.incidentId,
      );
      await prisma.fix.update({ where: { id: row.id }, data: { updatedAt: new Date(n * 1000) } });
    }
    await openPrs(20, 4, 1);
    await openPrs(5, 101, 2);
    server = githubServer((path) =>
      numberOf(path) === 1
        ? Response.json({ message: "limited" }, { status: 429, headers: { "retry-after": "60" } })
        : pull(),
    );
    const asked = new Map<number, number>();
    for (let pass = 0; pass < 3; pass++) {
      server.paths.length = 0;
      await prSync.syncOpenPullRequests();
      expect(server.paths).toHaveLength(25);
      for (const n of server.paths.map(numberOf)) asked.set(n, (asked.get(n) ?? 0) + 1);
    }
    // 75 reads over 28 PRs: each gets at least two, the limited one no more than the rest.
    expect(asked.size).toBe(28);
    expect(Math.min(...asked.values())).toBeGreaterThanOrEqual(2);
    expect(Math.max(...asked.values())).toBeLessThanOrEqual(3);
    expect(await prisma.fix.count({ where: { status: "pr_open" } })).toBe(28);
  });
});
