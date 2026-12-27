import { afterEach, describe, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { env } from "../src/config/env";
import { forEachLimited } from "../src/lib/concurrency";
import { installationToken } from "../src/modules/github/github.app";
import { GithubClient } from "../src/modules/github/github.client";
import { githubServer } from "./github-server";

let server: ReturnType<typeof githubServer> | undefined;
afterEach(() => {
  server?.stop();
  server = undefined;
});

describe("forEachLimited", () => {
  test("stops starting items after an error, and throws it once the running ones finish", async () => {
    const started: number[] = [];
    const finished: number[] = [];
    const slow = Promise.withResolvers<void>();
    const run = forEachLimited([0, 1, 2, 3], 2, async (item) => {
      started.push(item);
      if (item === 0) {
        setTimeout(slow.resolve, 5);
        throw new Error("first");
      }
      await slow.promise;
      finished.push(item);
    });
    await expect(run).rejects.toThrow("first");
    expect(started).toEqual([0, 1]);
    expect(finished).toEqual([1]);
  });

  test("handles no items", async () => {
    await forEachLimited([], 5, async () => {
      throw new Error("never");
    });
  });
});

describe("commit for a Vercel deployment", () => {
  type Reply = "match" | "none" | "older" | number;
  const sha = (i: number) => String(i).padStart(40, "0");
  const target = "https://vercel.com/team/app/HxWC3Ui";
  function serve(replies: Reply[]) {
    server = githubServer((path) => {
      if (path.endsWith("/commits"))
        return Response.json(replies.map((_, i) => ({ sha: sha(i), commit: { message: "m" } })));
      const reply = replies[Number(path.split("/commits/")[1]!.split("/")[0])]!;
      if (typeof reply === "number")
        return Response.json({ message: `failed ${reply}` }, { status: reply });
      if (reply === "none") return Response.json([]);
      const matching = { context: "Vercel", target_url: target };
      // Deployed again since: the status of the wanted deployment is no longer the latest one.
      return Response.json(
        reply === "older"
          ? [{ context: "Vercel", target_url: "https://vercel.com/team/app/Newer" }, matching]
          : [matching],
      );
    });
    return server;
  }
  const find = () =>
    new GithubClient("token").commitForVercelDeployment("team", "app", "main", "dpl_HxWC3Ui");
  const filled = (changes: Record<number, Reply>) =>
    Array.from({ length: 20 }, (_, i): Reply => changes[i] ?? "none");

  /** The result of reading one commit at a time, newest first. */
  function oneByOne(replies: Reply[]) {
    for (const [i, reply] of replies.entries()) {
      if (typeof reply === "number") return `error ${reply}`;
      if (reply !== "none") return sha(i);
    }
    return null;
  }

  for (const [name, replies] of [
    ["no commits", []],
    ["no match", filled({})],
    ["newest commit", filled({ 0: "match" })],
    ["last commit", filled({ 19: "match" })],
    ["two matches in one group", filled({ 2: "match", 4: "match" })],
    ["a status that is no longer the latest", filled({ 3: "older" })],
    ["a failure past the match", filled({ 2: "match", 3: 500, 4: 429 })],
    ["a rate limit before the match", filled({ 2: 429, 3: "match" })],
    ["a refusal on the newest commit", filled({ 0: 403, 1: "match" })],
  ] as [string, Reply[]][])
    test(`gives the same answer as one at a time: ${name}`, async () => {
      serve(replies);
      const result = await find().catch((err) => `error ${err.status}`);
      expect(result).toBe(oneByOne(replies));
    });

  test("reads the newest commit alone, then five at a time", async () => {
    const newest = serve(filled({ 0: "match" }));
    await find();
    expect(newest.paths).toHaveLength(2);
    expect(newest.maxOpen).toBe(1);
    newest.stop();

    const all = serve(filled({}));
    await find();
    expect(all.paths).toHaveLength(21);
    expect(new Set(all.paths).size).toBe(21);
    expect(all.maxOpen).toBe(5);
  });

  test("starts no more requests once GitHub limits it", async () => {
    const limited = serve(filled({ 1: 429 }));
    await expect(find()).rejects.toMatchObject({ status: 429 });
    expect(limited.paths).toHaveLength(7);
  });
});

describe("installation tokens", () => {
  Object.assign(env, {
    GITHUB_APP_ID: 1,
    GITHUB_APP_SLUG: "hotfix-test",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    GITHUB_APP_PRIVATE_KEY: generateKeyPairSync("rsa", { modulusLength: 2048 })
      .privateKey.export({ type: "pkcs8", format: "pem" })
      .toString(),
  });
  const idOf = (path: string) => Number(path.match(/installations\/(\d+)\//)![1]);
  const token = (path: string, n: number, lifetimeMs: number) =>
    Response.json(
      {
        token: `token-${idOf(path)}-${n}`,
        expires_at: new Date(Date.now() + lifetimeMs).toISOString(),
      },
      { status: 201 },
    );

  test("are requested once by callers that need one together, and never shared across installations", async () => {
    server = githubServer((path) => token(path, 1, 3600_000));
    const got = await Promise.all([901, 901, 902, 901, 902].map(installationToken));
    expect(got).toEqual([901, 901, 902, 901, 902].map((id) => `token-${id}-1`));
    expect(server.paths.map(idOf).sort()).toEqual([901, 902]);
    await installationToken(901);
    expect(server.paths).toHaveLength(2);
  });

  test("are requested again near expiry and after a failure", async () => {
    let calls = 0;
    server = githubServer((path) => {
      calls++;
      return calls === 1 ? new Response("down", { status: 502 }) : token(path, calls, 4 * 60_000);
    });
    const failed = await Promise.allSettled([installationToken(903), installationToken(903)]);
    expect(failed.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(calls).toBe(1);
    expect(await installationToken(903)).toBe("token-903-2");
    expect(await installationToken(903)).toBe("token-903-3");
  });
});
