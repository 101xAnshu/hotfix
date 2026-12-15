import { beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { prisma } from "@hotfix/db";
import { formatShortId, RECHECK_PENDING_PREFIX } from "@hotfix/shared";
import { fix, jobs, race, resetDb } from "./harness";

function github() {
  let closed = false;
  const pr = { merged: false, headSha: "A", draft: false };
  return {
    pr,
    getPullRequest: mock(async () => ({ ...pr, state: closed ? "closed" : "open" })),
    mergePullRequest: mock(async () => ({ merged: true })),
    closePullRequest: mock(async () => {
      closed = true;
    }),
    deleteBranch: mock(async () => {}),
    markReadyForReview: mock(async () => {}),
    listChecks: mock(async (): Promise<unknown[]> => []),
    listFiles: mock(async () => ["file.ts"]),
    getBranchSha: mock(async () => "base"),
    getFile: mock(async () => "before"),
    commitFiles: mock(async (_opts: unknown) => {
      pr.headSha = "B";
      return "B";
    }),
    openPullRequest: mock(async (_opts: unknown) => ({
      number: 1,
      url: "https://example.test/pull/1",
      baseSha: undefined as string | undefined,
    })),
    updatePullRequestBody: mock(async (_o: string, _r: string, _n: number, _body: string) => {}),
    addLabels: mock(async (_o: string, _r: string, _n: number, _labels: string[]) => {}),
  };
}

function gate() {
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  return {
    entered: entered.promise,
    release: release.resolve,
    async wait() {
      entered.resolve();
      await release.promise;
    },
  };
}

const current = (id: string) => prisma.fix.findUniqueOrThrow({ where: { id } });
const cleared = { actionClaim: null, actionClaimAt: null };
describe.skipIf(!process.env.TEST_DATABASE_URL)("fix transitions", () => {
  let gh: ReturnType<typeof github>;
  let service: typeof import("../../src/modules/fixes/fixes.service");
  let ci: typeof import("../../src/modules/fixes/ci");
  let prSync: typeof import("../../src/modules/fixes/pr-sync");
  let repairEdits: Array<{ path: string; search: string; replace: string }> | null = null;
  let githubForProjectError: Error | null = null;
  beforeAll(async () => {
    const original = { ...(await import("../../src/modules/github/github.app")) };
    mock.module("../../src/modules/github/github.app", () => ({
      ...original,
      githubForProject: async () => {
        if (githubForProjectError) {
          const err = githubForProjectError;
          githubForProjectError = null;
          throw err;
        }
        return gh;
      },
    }));
    const originalLlm = { ...(await import("../../src/modules/llm")) };
    mock.module("../../src/modules/llm", () => ({
      ...originalLlm,
      createLlmClient: () => ({
        provider: "openai_compatible",
        model: "fake",
        async diagnose() {
          const diagnosis = {
            title: "CI fix",
            summary: "Fix CI failure",
            rootCause: "Typo",
            severity: "high" as const,
            confidence: 0.9,
            category: "code_bug" as const,
            suspectCommit: null,
            fix: repairEdits ? { summary: "Fix CI", edits: repairEdits } : null,
            regressionTest: null,
            manualSteps: [],
            evidence: [],
          };
          return {
            diagnosis,
            rawText: JSON.stringify(diagnosis),
            usage: { inputTokens: 1, outputTokens: 1 },
            model: "fake",
          };
        },
        chat: async () => ({ text: "", usage: { inputTokens: 0, outputTokens: 0 }, model: "fake" }),
        ping: async () => {},
      }),
    }));
    service = await import("../../src/modules/fixes/fixes.service");
    ci = await import("../../src/modules/fixes/ci");
    prSync = await import("../../src/modules/fixes/pr-sync");
  });
  beforeEach(async () => {
    gh = github();
    await resetDb();
  });

  async function expectMerged(id: string, incidentId: string) {
    expect(await current(id)).toMatchObject({ status: "merged", ...cleared });
    // A merge isn't recovery: the incident stays open until a release with the fix runs clean.
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).toMatchObject({
      status: "open",
      stage: "merged",
      resolvedAt: null,
    });
    expect(await jobs()).toEqual([
      { type: "notify", payload: { incidentId, kind: "merged", fixId: id } },
    ]);
  }

  test("opening a PR starts CI on the committed SHA and blocks merge", async () => {
    const { id } = await fix({
      status: "ready",
      edits: [{ path: "file.ts", search: "before", replace: "after" }],
    });
    await service.openPullRequest(id);
    expect(await current(id)).toMatchObject({
      status: "pr_open",
      headSha: "B",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(await jobs()).toEqual([{ type: "watch_ci", payload: { fixId: id, headSha: "B" } }]);
    await expect(service.mergeFix(id, "owner")).rejects.toThrow("CI is still running");
    expect(gh.mergePullRequest).not.toHaveBeenCalled();
  });

  test("a regression test whose path was taken ships under another test name", async () => {
    const { id, incidentId } = await fix({
      status: "ready",
      edits: [{ path: "file.ts", search: "before", replace: "after" }],
      testPath: "src/cart.test.ts",
      testContent: "test()",
      reproduction: { status: "reproduced", summary: "Reproduced" },
    });
    const { seq } = await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } });
    gh.getFile.mockImplementation(async (...args: unknown[]) =>
      args[2] === "file.ts" || args[2] === "src/cart.test.ts" ? "before" : (null as never),
    );
    await service.openPullRequest(id);
    const alt = service.alternateTestPath("src/cart.test.ts", formatShortId(seq));
    expect(gh.commitFiles.mock.calls[0]![0]).toMatchObject({
      files: [
        { path: "file.ts", content: "after" },
        { path: alt, content: "test()" },
      ],
    });
    expect(await current(id)).toMatchObject({
      testPath: alt,
      reproduction: { status: "reproduced" },
    });
    expect(gh.openPullRequest.mock.calls[0]![0]).toMatchObject({ labels: ["hotfix"] });
  });

  for (const [baseRevision, verified] of [
    ["older0000", false],
    ["base", true],
  ] as const)
    test(`a proof made on ${verified ? "the same" : "an older"} base ${verified ? "stays verified" : "opens the PR as unverified"}`, async () => {
      const { id } = await fix({
        status: "ready",
        edits: [{ path: "file.ts", search: "before", replace: "after" }],
        testPath: "src/cart.test.ts",
        testContent: "test()",
        reproduction: {
          status: "reproduced",
          summary: "Reproduced",
          revision: "prod000",
          baseRevision,
        },
      });
      gh.getFile.mockImplementation(async (...args: unknown[]) =>
        args[2] === "file.ts" ? "before" : (null as never),
      );
      await service.openPullRequest(id);
      const stale = "Verification is stale: main moved from older00 to base after the sandbox run";
      const opened = gh.openPullRequest.mock.calls[0]![0] as { labels: string[]; body: string };
      expect(opened.labels).toEqual(verified ? ["hotfix"] : ["hotfix", "incident-fix-unverified"]);
      if (verified) expect(opened.body).not.toContain("Incident fix unverified");
      else expect(opened.body).toContain(`Incident fix unverified.** ${stale}`);
      expect(await current(id)).toMatchObject({
        status: "pr_open",
        reproduction: verified
          ? { status: "reproduced", baseRevision }
          : { status: "error", summary: stale, baseRevision },
      });
    });

  test("a base branch move during PR creation downgrades verification to stale", async () => {
    let head = "base0000";
    gh.getBranchSha.mockImplementation(async () => head);
    gh.commitFiles.mockImplementation(async () => {
      head = "moved999";
      return "prhead1";
    });
    gh.getFile.mockImplementation(async (...args: unknown[]) =>
      args[2] === "file.ts" ? "before" : (null as never),
    );
    const { id } = await fix({
      status: "ready",
      edits: [{ path: "file.ts", search: "before", replace: "after" }],
      testPath: "src/cart.test.ts",
      testContent: "test()",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base0000",
      },
    });
    await service.openPullRequest(id);
    const opened = gh.openPullRequest.mock.calls[0]![0] as { labels: string[]; body: string };
    expect(opened.labels).toEqual(["hotfix", "incident-fix-unverified"]);
    expect(opened.body).toContain("Incident fix unverified");
    expect(await current(id)).toMatchObject({
      status: "pr_open",
      reproduction: { status: "error", baseRevision: "base0000" },
    });
  });

  test("a base branch move during gh.openPullRequest reconciles PR body, labels, and stored verdict", async () => {
    gh.getBranchSha.mockImplementation(async () => "base0000");
    gh.openPullRequest.mockImplementation(async () => ({
      number: 1,
      url: "https://example.test/pull/1",
      baseSha: "moved777",
    }));
    gh.getFile.mockImplementation(async (...args: unknown[]) =>
      args[2] === "file.ts" ? "before" : (null as never),
    );
    const { id } = await fix({
      status: "ready",
      edits: [{ path: "file.ts", search: "before", replace: "after" }],
      testPath: "src/cart.test.ts",
      testContent: "test()",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base0000",
      },
    });
    await service.openPullRequest(id);
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(gh.updatePullRequestBody.mock.calls[0]![3]).toContain("Incident fix unverified");
    expect(gh.updatePullRequestBody.mock.calls[0]![3]).toContain("moved from base000 to moved77");
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
    expect(await current(id)).toMatchObject({
      status: "pr_open",
      reproduction: { status: "error", baseRevision: "base0000" },
    });
  });

  test("a historical record with a mismatched control opens as unverified", async () => {
    gh.getFile.mockImplementation(async (...args: unknown[]) =>
      args[2] === "file.ts" ? "before" : (null as never),
    );
    const { id } = await fix({
      status: "ready",
      edits: [{ path: "file.ts", search: "before", replace: "after" }],
      testPath: "src/cart.test.ts",
      testContent: "test()",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        control: { status: "failed", runs: [{ exitCode: 1, matched: false }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
      },
    });
    await service.openPullRequest(id);
    const opened = gh.openPullRequest.mock.calls[0]![0] as { labels: string[]; body: string };
    expect(opened.labels).toEqual(["hotfix", "incident-fix-unverified"]);
    expect(opened.body).toContain("Incident fix unverified");
    expect(await current(id)).toMatchObject({
      status: "pr_open",
      reproduction: { status: "different_failure" },
    });
  });

  test("an external PR head change invalidates verification, updates PR body and labels, and restarts CI", async () => {
    const { id, incidentId } = await fix({
      headSha: "bbb2222",
      ciSha: "bbb2222",
      ciStatus: "passed",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "bbb2222",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.headSha = "ddd4444";
    await expect(service.mergeFix(id, "owner")).rejects.toThrow(/^PR #1 changed since CI/);
    expect(await current(id)).toMatchObject({
      headSha: "ddd4444",
      ciStatus: "pending",
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from bbb2222 to ddd4444 after the sandbox run",
      },
    });
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(gh.updatePullRequestBody.mock.calls[0]![3]).toContain("Incident fix unverified");
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
  });

  test("changed PR head requires fresh checks and releases the claim", async () => {
    const { id, incidentId } = await fix();
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.headSha = "B";
    await expect(service.mergeFix(id, "owner")).rejects.toThrow(/^PR #1 changed since CI/);
    expect(await prisma.activity.count({ where: { type: "pr.merge_blocked" } })).toBe(1);
    expect(await current(id)).toMatchObject({
      headSha: "B",
      ciStatus: "pending",
      ciSha: null,
      ...cleared,
    });
    expect(await jobs()).toEqual([{ type: "watch_ci", payload: { fixId: id, headSha: "B" } }]);
    expect(gh.mergePullRequest).not.toHaveBeenCalled();
  });

  test("a closed PR blocks the merge while a GitHub error records a failure", async () => {
    const { id } = await fix();
    gh.getPullRequest.mockResolvedValueOnce({ ...gh.pr, state: "closed" });
    await expect(service.mergeFix(id, "owner")).rejects.toThrow(/^PR #1 was closed on GitHub$/);
    gh.mergePullRequest.mockRejectedValueOnce(
      Object.assign(new Error("Conflict"), { status: 409 }),
    );
    await expect(service.mergeFix(id, "owner")).rejects.toThrow(
      /^Couldn't merge PR #1: GitHub refused/,
    );
    expect(await prisma.activity.count({ where: { type: "pr.merge_blocked" } })).toBe(1);
    expect(await prisma.activity.count({ where: { type: "pr.failed" } })).toBe(1);
  });

  test("syncing an open pull request never merges it when CI has since passed", async () => {
    const { id } = await fix();
    await service.mergeFix(id, "owner", { syncOnly: true });
    expect(gh.mergePullRequest).not.toHaveBeenCalled();
    expect(await current(id)).toMatchObject({ status: "pr_open", ...cleared });
    expect(await jobs()).toEqual([]);
  });

  for (const sha of ["A", null]) {
    test(`merge uses the recorded CI SHA (${sha})`, async () => {
      const { id, incidentId } = await fix({ ciSha: sha, ciStatus: sha ? "passed" : null });
      if (!sha) await prisma.project.updateMany({ data: { requireCi: false } }); // legacy fix, no CI
      await service.mergeFix(id, "owner");
      expect(gh.mergePullRequest).toHaveBeenCalledTimes(1);
      expect(gh.mergePullRequest).toHaveBeenCalledWith(
        "team",
        "app",
        1,
        expect.any(String),
        sha ?? undefined,
      );
      await expectMerged(id, incidentId);
    });
  }

  test("unreadable checks block merge and preserve the permissions hint", async () => {
    const { id, incidentId } = await fix({ ciStatus: "pending", ciSha: null });
    const { workspaceId } = await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } });
    const { actionUrl, executeAction } = await import("../../src/modules/actions/actions.service");
    const token = actionUrl("merge", workspaceId, incidentId, id).split("/").pop()!;
    gh.listChecks.mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }));
    await ci.watchCi(id, "A");
    expect(await current(id)).toMatchObject({
      ciStatus: "unknown",
      ciSummary: expect.stringContaining("permissions"),
    });
    gh.pr.headSha = "B";
    await expect(executeAction(token)).rejects.toThrow("Checking CI again");
    expect(await current(id)).toMatchObject({
      ciStatus: "pending",
      ciSha: null,
      headSha: "B",
      ...cleared,
    });
    expect(await jobs()).toContainEqual({ type: "watch_ci", payload: { fixId: id, headSha: "B" } });
    expect(gh.mergePullRequest).not.toHaveBeenCalled();
  });

  race("stale watchers cannot finish CI after a repair", async () => {
    gh = github();
    const { id } = await fix({ ciStatus: "pending", ciSha: null });
    await ci.watchCi(id, "older");
    expect(gh.listChecks).not.toHaveBeenCalled();
    const barrier = gate();
    gh.listChecks.mockImplementationOnce(async () => {
      await barrier.wait();
      throw Object.assign(new Error("Checks unavailable"), { status: 403 });
    });
    const watcher = ci.watchCi(id, "A");
    await barrier.entered;
    const repaired = await prisma.fix.update({ where: { id }, data: { headSha: "B" } });
    barrier.release();
    await watcher;
    expect(await current(id)).toEqual(repaired);
    expect(await jobs()).toEqual([]);
    expect(await prisma.activity.count()).toBe(0);
  });

  race("merge and dismissal exclude each other while GitHub is in flight", async (i) => {
    gh = github();
    const { id } = await fix();
    const merging = i % 2 === 0;
    const barrier = gate();
    gh.getPullRequest.mockImplementationOnce(async () => {
      await barrier.wait();
      return { ...gh.pr, state: "open" };
    });
    const winner = merging ? service.mergeFix : service.dismissFix;
    const loser = merging ? service.dismissFix : service.mergeFix;
    const running = winner(id, "first");
    await barrier.entered;
    try {
      await expect(loser(id, "second")).rejects.toThrow("in progress");
    } finally {
      barrier.release();
      await running;
    }
    expect(await current(id)).toMatchObject({ status: merging ? "merged" : "closed", ...cleared });
    expect(gh.mergePullRequest).toHaveBeenCalledTimes(merging ? 1 : 0);
    expect(gh.closePullRequest).toHaveBeenCalledTimes(merging ? 0 : 1);
  });

  for (const status of ["merged", "closed", "dismissed"] as const) {
    test(`dismiss preserves a ${status} fix and incident`, async () => {
      const row = await fix({ status });
      const where = { id: row.incidentId };
      const before = await prisma.incident.findUniqueOrThrow({ where });
      const action = service.dismissFix(row.id, "owner");
      if (status === "merged") await expect(action).rejects.toThrow("already merged");
      else await action;
      expect(await current(row.id)).toEqual(row);
      expect(await prisma.incident.findUniqueOrThrow({ where })).toEqual(before);
      expect(gh.getPullRequest).not.toHaveBeenCalled();
    });
  }

  for (const ciStatus of ["unknown", "failed", "pending", "passed"]) {
    test(`a remote merge finalizes exactly once with CI ${ciStatus}`, async () => {
      const { id, incidentId } = await fix({ ciStatus });
      gh.pr.merged = true;
      await service.mergeFix(id, "owner");
      await service.mergeFix(id, "owner");
      await expectMerged(id, incidentId);
      expect(gh.mergePullRequest).not.toHaveBeenCalled();
    });
  }

  test("exhausted CI reports unreadable results only for the pending head", async () => {
    const { id, incidentId } = await fix({ ciStatus: "pending", ciSha: null });
    // While CI runs, the incident waits on this PR.
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    await ci.failCiWatch(id, "older", "timeout");
    expect(await jobs()).toEqual([]);
    await ci.failCiWatch(id, "A", "timeout");
    await ci.failCiWatch(id, "A", "later");
    expect(await current(id)).toMatchObject({
      ciStatus: "unknown",
      ciSummary: "Hotfix couldn't read the CI results: timeout",
    });
    expect(await stageOf(incidentId)).toBe("pr_open");
    expect(await jobs()).toEqual([
      { type: "notify", payload: { incidentId, fixId: id, kind: "pr_opened", headSha: "A" } },
    ]);
  });

  race("expired merge claim cannot finalize after takeover", async () => {
    gh = github();
    const { id, incidentId } = await fix();
    const barrier = gate();
    gh.pr.merged = true;
    gh.getPullRequest.mockImplementationOnce(async () => {
      await barrier.wait();
      return { ...gh.pr, state: "closed" };
    });
    const first = service.mergeFix(id, "first");
    await barrier.entered;
    await prisma.fix.update({
      where: { id },
      data: { actionClaimAt: new Date(Date.now() - 121000) },
    });
    await service.mergeFix(id, "second");
    const before = await current(id);
    barrier.release();
    await expect(first).rejects.toThrow("in progress");
    expect(await current(id)).toEqual(before);
    await expectMerged(id, incidentId);
    expect(await prisma.activity.count({ where: { type: "pr.merged" } })).toBe(1);
  });
  test("a PR merged on GitHub is recorded without anyone clicking", async () => {
    const { id, incidentId } = await fix();
    gh.pr.merged = true;
    await prSync.syncOpenPullRequests();
    expect(gh.mergePullRequest).not.toHaveBeenCalled();
    await expectMerged(id, incidentId);
    expect((await prisma.activity.findFirstOrThrow({ where: { type: "pr.merged" } })).actor).toBe(
      "GitHub",
    );
  });

  test("a PR closed on GitHub stops offering merge", async () => {
    const { id, incidentId } = await fix();
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    await gh.closePullRequest();
    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({ status: "closed" });
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "diagnosed",
    );
    expect(await prisma.activity.count({ where: { type: "pr.closed" } })).toBe(1);
    expect(gh.deleteBranch).not.toHaveBeenCalled();
  });

  test("a PR that keeps failing moves to the back instead of blocking the rest", async () => {
    const broken = await fix();
    const healthy = await fix({ prNumber: 2 });
    await prisma.fix.update({ where: { id: broken.id }, data: { updatedAt: new Date(0) } });
    gh.getPullRequest.mockImplementation(async (...args: unknown[]) => {
      if (args[2] === 1) throw new Error("Not Found");
      return { ...gh.pr, merged: true, state: "closed" };
    });
    const before = Date.now();
    await prSync.syncOpenPullRequests();
    expect((await current(healthy.id)).status).toBe("merged");
    expect((await current(broken.id)).updatedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(await prisma.activity.count({ where: { type: "pr.failed" } })).toBe(0);
  });

  test("an abandoned claim doesn't stop the sync", async () => {
    const { id, incidentId } = await fix({
      actionClaim: "merge",
      actionClaimAt: new Date(Date.now() - 121_000),
    });
    gh.pr.merged = true;
    await prSync.syncOpenPullRequests();
    await expectMerged(id, incidentId);
  });

  test("closing an old PR leaves an incident that moved on alone", async () => {
    const { id, incidentId } = await fix();
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "reproducing" } });
    await gh.closePullRequest();
    await prSync.syncOpenPullRequests();
    expect((await current(id)).status).toBe("closed");
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "reproducing",
    );
  });

  test("closing an old PR keeps the incident on the newer open PR", async () => {
    const old = await fix();
    const incidentId = old.incidentId;
    await fix({ prNumber: 2 }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.getPullRequest.mockImplementation(async (...args: unknown[]) => ({
      ...gh.pr,
      state: args[2] === 1 ? "closed" : "open",
    }));
    await prSync.syncOpenPullRequests();
    expect((await current(old.id)).status).toBe("closed");
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "pr_open",
    );
  });

  test("dismissing an old PR keeps the incident on the newer open PR", async () => {
    const old = await fix();
    const incidentId = old.incidentId;
    await fix({ prNumber: 2 }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    await service.dismissFix(old.id, "me");
    expect((await current(old.id)).status).toBe("closed");
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "pr_open",
    );
  });

  race("closing an incident's last two PRs at once still resets it", async () => {
    gh = github();
    const first = await fix();
    const incidentId = first.incidentId;
    const second = await fix({ prNumber: 2 }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.getPullRequest.mockImplementation(async () => ({ ...gh.pr, state: "closed" }));
    await Promise.all([prSync.syncPullRequest(first.id), prSync.syncPullRequest(second.id)]);
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "diagnosed",
    );
  });

  test("dismissing an old PR doesn't undo a newer merge", async () => {
    const old = await fix();
    const incidentId = old.incidentId;
    await fix({ prNumber: 2, status: "merged" }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "merged" } });
    await service.dismissFix(old.id, "me");
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "merged",
    );
  });

  test("dismissing a new patch puts the incident back on the PR still open", async () => {
    const open = await fix();
    const incidentId = open.incidentId;
    const ready = await fix({ status: "ready", prNumber: null }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "fix_ready" } });
    await service.dismissFix(ready.id, "me");
    expect((await current(ready.id)).status).toBe("dismissed");
    expect((await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).stage).toBe(
      "pr_open",
    );
  });

  const stageOf = async (id: string) =>
    (await prisma.incident.findUniqueOrThrow({ where: { id } })).stage;

  test("dismissing an old PR keeps the incident on a newer PR whose CI failed", async () => {
    const old = await fix();
    const incidentId = old.incidentId;
    await fix({ prNumber: 2, ciStatus: "failed" }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "needs_human" } });
    await service.dismissFix(old.id, "me");
    expect(await stageOf(incidentId)).toBe("needs_human");
  });

  test("dismissing the PR whose CI failed puts the incident on the healthy one", async () => {
    const failed = await fix({ ciStatus: "failed" });
    const incidentId = failed.incidentId;
    await fix({ prNumber: 2 }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "needs_human" } });
    await service.dismissFix(failed.id, "me");
    expect(await stageOf(incidentId)).toBe("pr_open");
  });

  test("a PR whose CI failed, closed on GitHub, puts the incident back to diagnosed", async () => {
    const { id, incidentId } = await fix({ ciStatus: "failed" });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "needs_human" } });
    await gh.closePullRequest();
    await prSync.syncOpenPullRequests();
    expect((await current(id)).status).toBe("closed");
    expect(await stageOf(incidentId)).toBe("diagnosed");
  });

  test("an older PR whose CI failed doesn't outrank the newest open PR", async () => {
    const failedOld = await fix({ ciStatus: "failed", createdAt: new Date(1000) });
    const incidentId = failedOld.incidentId;
    await fix({ prNumber: 2, createdAt: new Date(2000) }, incidentId);
    const third = await fix(
      { status: "ready", prNumber: null, createdAt: new Date(3000) },
      incidentId,
    );
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "fix_ready" } });
    await service.dismissFix(third.id, "me");
    expect(await stageOf(incidentId)).toBe("pr_open");
  });

  test("two PRs created in the same millisecond settle the same way every time", async () => {
    const at = new Date(1000);
    for (let i = 0; i < 5; i++) {
      await resetDb();
      const a = await fix({ id: "fix_a", ciStatus: "failed", createdAt: at });
      await fix({ id: "fix_b", prNumber: 2, createdAt: at }, a.incidentId);
      const ready = await fix({ status: "ready", prNumber: null }, a.incidentId);
      await prisma.incident.update({ where: { id: a.incidentId }, data: { stage: "fix_ready" } });
      await service.dismissFix(ready.id, "me");
      // "fix_b" sorts after "fix_a", so it counts as the newer one: CI didn't fail there.
      expect(await stageOf(a.incidentId)).toBe("pr_open");
    }
  });

  test("CI failing on an older PR doesn't mark the incident while a newer PR is fine", async () => {
    const old = await fix({
      ciStatus: "pending",
      ciSha: null,
      ciStartedAt: new Date(0),
      createdAt: new Date(1000),
    });
    const incidentId = old.incidentId;
    await fix({ prNumber: 2, createdAt: new Date(2000) }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    const running = {
      id: 1,
      name: "ci",
      status: "in_progress",
      conclusion: null,
      url: null,
      summary: null,
    };
    gh.listChecks.mockImplementation(async () => [running]);
    await ci.watchCi(old.id, "A");
    expect((await current(old.id)).ciStatus).toBe("failed");
    expect(await stageOf(incidentId)).toBe("pr_open");
    // Recorded, but nobody is paged about a PR the incident no longer waits on.
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
    expect(
      (await prisma.activity.findFirstOrThrow({ where: { type: "ci.failed" } })).message,
    ).toContain("No one was notified");
  });

  for (const status of ["resolved", "ignored"] as const)
    test(`CI finishing on an incident ${status} by hand doesn't page anyone again`, async () => {
      const { id, incidentId } = await fix({
        ciStatus: "pending",
        ciSha: null,
        ciStartedAt: new Date(0),
      });
      await prisma.incident.update({
        where: { id: incidentId },
        data: { stage: "pr_open", status },
      });
      const running = {
        id: 1,
        name: "ci",
        status: "in_progress",
        conclusion: null,
        url: null,
        summary: null,
      };
      gh.listChecks.mockImplementation(async () => [running]);
      await ci.watchCi(id, "A");
      expect((await current(id)).ciStatus).toBe("failed");
      expect(await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).toMatchObject({
        status,
        stage: "pr_open",
      });
      expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
    });

  const passed = {
    id: 1,
    name: "ci",
    status: "completed",
    conclusion: "success",
    url: null,
    summary: null,
  };

  test("Merge restarting CI after a re-analysis brings the merge prompt back", async () => {
    // A re-analysis found no new patch; then someone clicks Merge on the PR still open.
    const { id, incidentId } = await fix({ ciStatus: "unknown", ciSha: null });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "diagnosed" } });
    await expect(service.mergeFix(id, "me")).rejects.toThrow("Checking CI again");
    expect(await stageOf(incidentId)).toBe("pr_open");
    gh.listChecks.mockImplementation(async () => [passed]);
    await ci.watchCi(id, "A");
    expect(await jobs()).toContainEqual({
      type: "notify",
      payload: { incidentId, fixId: id, kind: "pr_opened", headSha: "A" },
    });
  });

  test("Merge on an older PR doesn't push aside a newer patch", async () => {
    const old = await fix({ ciStatus: "unknown", ciSha: null });
    const incidentId = old.incidentId;
    await fix({ status: "ready", prNumber: null }, incidentId);
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "fix_ready" } });
    await expect(service.mergeFix(old.id, "me")).rejects.toThrow("on newer work now");
    expect(await stageOf(incidentId)).toBe("fix_ready");
    gh.listChecks.mockImplementation(async () => [passed]);
    await ci.watchCi(old.id, "A");
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
  });

  test("reopening an incident catches its stage up with its PRs", async () => {
    const { id, incidentId } = await fix({ status: "closed", ciStatus: "failed" });
    const row = await prisma.incident.update({
      where: { id: incidentId },
      data: { stage: "needs_human", status: "resolved" },
    });
    const { setIncidentStatus } = await import("../../src/modules/incidents/incidents.service");
    await setIncidentStatus(row.workspaceId, incidentId, "open", "me");
    expect(await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } })).toMatchObject({
      status: "open",
      stage: "diagnosed",
    });
    expect((await current(id)).status).toBe("closed");
  });

  test("CI finishing while a new analysis runs sends nothing", async () => {
    const { id, incidentId } = await fix({ ciStatus: "pending", ciSha: null });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "analyzing" } });
    const done = {
      id: 1,
      name: "ci",
      status: "completed",
      conclusion: "success",
      url: null,
      summary: null,
    };
    gh.listChecks.mockImplementation(async () => [done]);
    await ci.watchCi(id, "A");
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
  });

  test("CI finishing after the incident merged another PR sends nothing", async () => {
    const old = await fix({ ciStatus: "pending", ciSha: null, ciStartedAt: new Date(0) });
    await prisma.incident.update({ where: { id: old.incidentId }, data: { stage: "merged" } });
    const running = {
      id: 1,
      name: "ci",
      status: "in_progress",
      conclusion: null,
      url: null,
      summary: null,
    };
    gh.listChecks.mockImplementation(async () => [running]);
    await ci.watchCi(old.id, "A");
    expect(await stageOf(old.incidentId)).toBe("merged");
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
  });

  test("CI passing on an older PR doesn't announce it as ready", async () => {
    const old = await fix({ ciStatus: "pending", ciSha: null, createdAt: new Date(1000) });
    await fix({ prNumber: 2, createdAt: new Date(2000) }, old.incidentId);
    await prisma.incident.update({ where: { id: old.incidentId }, data: { stage: "pr_open" } });
    const done = {
      id: 1,
      name: "ci",
      status: "completed",
      conclusion: "success",
      url: null,
      summary: null,
    };
    gh.listChecks.mockImplementation(async () => [done]);
    await ci.watchCi(old.id, "A");
    expect((await current(old.id)).ciStatus).toBe("passed");
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
  });

  test("CI failing on the only open PR hands the incident to a person", async () => {
    const { id, incidentId } = await fix({
      ciStatus: "pending",
      ciSha: null,
      ciStartedAt: new Date(0),
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    const running = {
      id: 1,
      name: "ci",
      status: "in_progress",
      conclusion: null,
      url: null,
      summary: null,
    };
    gh.listChecks.mockImplementation(async () => [running]);
    await ci.watchCi(id, "A");
    expect((await current(id)).ciStatus).toBe("failed");
    expect(await stageOf(incidentId)).toBe("needs_human");
    expect(await jobs()).toContainEqual({
      type: "notify",
      payload: { incidentId, fixId: id, kind: "handoff", reason: "ci_failed", headSha: "A" },
    });
  });

  test("dismissing the patch being reproduced moves the incident on", async () => {
    const f = await fix({ status: "ready", prNumber: null });
    await prisma.incident.update({ where: { id: f.incidentId }, data: { stage: "reproducing" } });
    await service.dismissFix(f.id, "me");
    expect(await stageOf(f.incidentId)).toBe("diagnosed");
  });

  test("asking twice for the same PR queues it once", async () => {
    const f = await fix({ status: "ready", prNumber: null });
    const row = await prisma.incident.update({
      where: { id: f.incidentId },
      data: { stage: "fix_ready" },
    });
    const results = await Promise.allSettled([
      service.requestOpenPullRequest(row.workspaceId, row.id, "me"),
      service.requestOpenPullRequest(row.workspaceId, row.id, "me"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await jobs()).filter((j) => j.type === "open_pull_request")).toHaveLength(1);
  });

  test("an open PR is left alone", async () => {
    const { id } = await fix();
    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({ status: "pr_open", ...cleared });
    expect(await jobs()).toEqual([]);
  });

  test("PR sync detects an external head push, invalidates verification, restarts CI, and blocks old notification merges", async () => {
    const { id, incidentId } = await fix({
      headSha: "bbb2222",
      ciSha: "bbb2222",
      ciStatus: "passed",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "bbb2222",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    const { workspaceId } = await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    const { actionUrl, describeAction, executeAction } = await import(
      "../../src/modules/actions/actions.service"
    );
    const { runChatAction } = await import("../../src/modules/notifications/chat-actions");
    const oldToken = actionUrl("merge", workspaceId, incidentId, id).split("/").pop()!;
    expect((await describeAction(oldToken)).available).toBe(true);

    // An external commit arrives on GitHub and is discovered by periodic PR sync.
    gh.pr.headSha = "eee5555";
    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({
      headSha: "eee5555",
      ciStatus: "pending",
      ciSha: null,
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from bbb2222 to eee5555 after the sandbox run",
      },
    });
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(gh.updatePullRequestBody.mock.calls[0]![3]).toContain("Incident fix unverified");
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
    expect(await jobs()).toContainEqual({
      type: "watch_ci",
      payload: { fixId: id, headSha: "eee5555" },
    });

    // CI passes on the new unverified head.
    gh.listChecks.mockImplementation(async () => [passed]);
    await ci.watchCi(id, "eee5555");
    expect(await current(id)).toMatchObject({ ciStatus: "passed", ciSha: "eee5555" });

    // Older signed action links and chat Merge buttons must stay blocked on the unverified head.
    const described = await describeAction(oldToken);
    expect(described.available).toBe(false);
    expect(described.unavailableReason).toContain("not verified");
    await expect(executeAction(oldToken)).rejects.toThrow("not verified");
    await expect(runChatAction(workspaceId, "m", id, "alice", "telegram")).rejects.toThrow(
      "not verified",
    );
    expect(gh.mergePullRequest).not.toHaveBeenCalled();

    // Explicit dashboard merge remains available after human review.
    await service.mergeFix(id, "alice", { via: "dashboard" });
    expect(gh.mergePullRequest).toHaveBeenCalledTimes(1);
  });

  test("watchCi catches an external head push instead of finishing CI on the superseded commit", async () => {
    const { id, incidentId } = await fix({
      headSha: "bbb2222",
      ciSha: null,
      ciStatus: "pending",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "bbb2222",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.headSha = "fff6666";
    gh.listChecks.mockImplementation(async () => [passed]);

    await ci.watchCi(id, "bbb2222");
    expect(gh.listChecks).not.toHaveBeenCalled();
    expect(await current(id)).toMatchObject({
      headSha: "fff6666",
      ciStatus: "pending",
      ciSha: null,
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from bbb2222 to fff6666 after the sandbox run",
      },
    });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "fff6666" } },
    ]);
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
  });

  test("legacy fix with no reproduction record is marked stale on external head move and blocks notification merges", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: "aaa1111",
      ciStatus: "passed",
    });
    const { workspaceId } = await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    const { actionUrl, describeAction, executeAction } = await import(
      "../../src/modules/actions/actions.service"
    );
    const { runChatAction } = await import("../../src/modules/notifications/chat-actions");
    const oldToken = actionUrl("merge", workspaceId, incidentId, id).split("/").pop()!;
    expect((await describeAction(oldToken)).available).toBe(true);

    gh.pr.headSha = "bbb2222";
    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({
      headSha: "bbb2222",
      ciStatus: "pending",
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from aaa1111 to bbb2222 outside Hotfix",
      },
    });
    gh.listChecks.mockImplementation(async () => [passed]);
    await ci.watchCi(id, "bbb2222");
    expect((await describeAction(oldToken)).available).toBe(false);
    await expect(executeAction(oldToken)).rejects.toThrow("not verified");
    await expect(runChatAction(workspaceId, "m", id, "alice", "slack")).rejects.toThrow(
      "not verified",
    );
    expect(gh.mergePullRequest).not.toHaveBeenCalled();
  });

  test("mergeFix detects an external head move even when previous CI had failed", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: "aaa1111",
      ciStatus: "failed",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "aaa1111",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "needs_human" } });
    gh.pr.headSha = "ccc3333";
    await expect(service.mergeFix(id, "owner")).rejects.toThrow(/^PR #1 changed since CI/);
    expect(await current(id)).toMatchObject({
      headSha: "ccc3333",
      ciStatus: "pending",
      ciSha: null,
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from aaa1111 to ccc3333 after the sandbox run",
      },
    });
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ccc3333" } },
    ]);
  });

  test("direct GitHub merge on an externally pushed head clears stale CI and updates PR metadata", async () => {
    const { id } = await fix({
      headSha: "aaa1111",
      ciSha: "aaa1111",
      ciStatus: "passed",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "aaa1111",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    gh.pr.merged = true;
    gh.pr.headSha = "ddd4444";
    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({
      status: "merged",
      headSha: "ddd4444",
      ciStatus: "unknown",
      ciSha: null,
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from aaa1111 to ddd4444 after the sandbox run",
      },
    });
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(gh.updatePullRequestBody.mock.calls[0]![3]).toContain("Incident fix unverified");
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
  });

  test("active repair claim stops watchCi from finalizing the superseded head", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
      actionClaim: "repair",
      actionClaimAt: new Date(),
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.headSha = "bbb2222";
    gh.listChecks.mockImplementation(async () => [passed]);

    await ci.watchCi(id, "aaa1111");
    expect(gh.listChecks).not.toHaveBeenCalled();
    expect(await current(id)).toMatchObject({
      headSha: "aaa1111",
      ciStatus: "pending",
      actionClaim: "repair",
    });
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
  });

  test("watchCi does not announce an already merged or closed PR as ready to merge", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.merged = true;
    gh.listChecks.mockImplementation(async () => [passed]);

    await ci.watchCi(id, "aaa1111");
    expect(gh.listChecks).not.toHaveBeenCalled();
    expect((await current(id)).ciStatus).toBe("pending");
    expect(await jobs()).toEqual([]);
  });

  test("direct GitHub merge on an externally moved head refreshes PR metadata even for already-unverified proofs", async () => {
    const { id } = await fix({
      headSha: "aaa1111",
      ciSha: "aaa1111",
      ciStatus: "passed",
      reproduction: {
        status: "error",
        summary: `${RECHECK_PENDING_PREFIX} re-running the regression test on aaa1111`,
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "aaa1111",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: null,
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    gh.pr.merged = true;
    gh.pr.headSha = "eee5555";
    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({
      status: "merged",
      headSha: "eee5555",
      ciStatus: "unknown",
      ciSha: null,
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from aaa1111 to eee5555 after the sandbox run",
      },
    });
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(gh.updatePullRequestBody.mock.calls[0]![3]).toContain("Incident fix unverified");
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
  });

  test("a temporary merge claim defers watchCi instead of stalling CI forever", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.headSha = "aaa1111";
    const checksGate = gate();
    gh.listChecks.mockImplementationOnce(async () => {
      await checksGate.wait();
      return [passed];
    });

    const watching = ci.watchCi(id, "aaa1111");
    await checksGate.entered;
    // Simulate a concurrent merge attempt grabbing a short-lived claim while listChecks is in flight.
    await prisma.fix.update({
      where: { id },
      data: { actionClaim: "merge", actionClaimAt: new Date() },
    });
    checksGate.release();
    await watching;

    expect(await current(id)).toMatchObject({ ciStatus: "pending", actionClaim: "merge" });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "aaa1111" } },
    ]);

    // Once the merge rejects pending CI and releases its claim, the deferred watch completes CI.
    await prisma.fix.update({ where: { id }, data: cleared });
    gh.listChecks.mockImplementationOnce(async () => [passed]);
    await ci.watchCi(id, "aaa1111");
    expect(await current(id)).toMatchObject({ ciStatus: "passed", ciSha: "aaa1111" });
  });

  test("a failed getPullRequest lookup during watchCi rejects instead of finalizing a stale head", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.getPullRequest.mockRejectedValueOnce(new Error("GitHub 502"));
    gh.listChecks.mockImplementation(async () => [passed]);

    await expect(ci.watchCi(id, "aaa1111")).rejects.toThrow("GitHub 502");
    expect(gh.listChecks).not.toHaveBeenCalled();
    expect(await current(id)).toMatchObject({ ciStatus: "pending", ciSha: null });
    expect(await jobs()).toEqual([]);
  });

  test("non-fast-forward repair rejection syncs the new external head without sending a stale failure", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
      reproduction: {
        status: "reproduced",
        summary: "Reproduced",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "aaa1111",
        before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
        after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    const inc = await prisma.incident.update({
      where: { id: incidentId },
      data: { stage: "pr_open" },
    });
    await prisma.workspaceSettings.create({
      data: { workspaceId: inc.workspaceId, llmProvider: "openai_compatible", llmModel: "fake" },
    });
    await prisma.event.create({
      data: {
        projectId: inc.projectId,
        incidentId,
        source: "sentry",
        level: "error",
        message: "boom",
        occurredAt: new Date(),
        frames: [{ file: "file.ts", line: 1, inApp: true }],
      },
    });
    repairEdits = [{ path: "file.ts", search: "before", replace: "after" }];
    gh.pr.headSha = "aaa1111";
    gh.getBranchSha.mockImplementation(async () => "aaa1111");
    gh.listChecks.mockImplementation(async () => [
      {
        name: "test",
        status: "completed",
        conclusion: "failure",
        url: null,
        summary: "test failed",
        text: "expected 1 to be 2",
      },
    ]);
    // External push lands right between preflight getPullRequest and commitFiles(..., force: false).
    gh.commitFiles.mockImplementationOnce(async (opts: unknown) => {
      expect(opts).toMatchObject({ force: false });
      gh.pr.headSha = "ext9999";
      throw new Error("Update is not a fast forward");
    });

    try {
      await ci.watchCi(id, "aaa1111");
    } finally {
      repairEdits = null;
    }

    expect(await current(id)).toMatchObject({
      headSha: "ext9999",
      ciStatus: "pending",
      ciSha: null,
      actionClaim: null,
      reproduction: {
        status: "error",
        summary: "Verification is stale: PR #1 moved from aaa1111 to ext9999 after the sandbox run",
      },
    });
    expect(gh.addLabels).toHaveBeenCalledWith("team", "app", 1, ["incident-fix-unverified"]);
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ext9999" } },
    ]);
  });

  test("failed recovery getPullRequest after rejected repair rethrows instead of finalizing stale CI", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
    });
    const inc = await prisma.incident.update({
      where: { id: incidentId },
      data: { stage: "pr_open" },
    });
    await prisma.workspaceSettings.create({
      data: { workspaceId: inc.workspaceId, llmProvider: "openai_compatible", llmModel: "fake" },
    });
    await prisma.event.create({
      data: {
        projectId: inc.projectId,
        incidentId,
        source: "sentry",
        level: "error",
        message: "boom",
        occurredAt: new Date(),
        frames: [{ file: "file.ts", line: 1, inApp: true }],
      },
    });
    repairEdits = [{ path: "file.ts", search: "before", replace: "after" }];
    gh.pr.headSha = "aaa1111";
    gh.getBranchSha.mockImplementation(async () => "aaa1111");
    gh.listChecks.mockImplementation(async () => [
      {
        name: "test",
        status: "completed",
        conclusion: "failure",
        url: null,
        summary: "test failed",
        text: "expected 1 to be 2",
      },
    ]);
    gh.commitFiles.mockImplementationOnce(async () => {
      gh.getPullRequest.mockRejectedValueOnce(new Error("GitHub 502"));
      throw new Error("Update is not a fast forward");
    });

    try {
      await expect(ci.watchCi(id, "aaa1111")).rejects.toThrow(/PR head/);
    } finally {
      repairEdits = null;
    }

    expect(await current(id)).toMatchObject({
      headSha: "aaa1111",
      ciStatus: "pending",
      ciSha: null,
      actionClaim: null,
    });
    expect((await jobs()).filter((j) => j.type === "notify")).toEqual([]);
  });

  test("external push during CI check or repair no-patch return syncs the new head instead of publishing stale results", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
    });
    const inc = await prisma.incident.update({
      where: { id: incidentId },
      data: { stage: "pr_open" },
    });
    await prisma.workspaceSettings.create({
      data: { workspaceId: inc.workspaceId, llmProvider: "openai_compatible", llmModel: "fake" },
    });
    gh.pr.headSha = "aaa1111";
    // External push lands while listChecks is in flight; finish() must re-verify and sync.
    gh.listChecks.mockImplementationOnce(async () => {
      gh.pr.headSha = "ext7777";
      return [passed];
    });
    await ci.watchCi(id, "aaa1111");
    expect(await current(id)).toMatchObject({
      headSha: "ext7777",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ext7777" } },
    ]);

    // And when repair sees a newer context.baseSha before returning no-patch, it syncs instead of failing.
    await prisma.job.deleteMany();
    gh.pr.headSha = "ext7777";
    gh.getBranchSha.mockImplementation(async () => "ext8888");
    gh.listChecks.mockImplementationOnce(async () => [
      {
        name: "test",
        status: "completed",
        conclusion: "failure",
        url: null,
        summary: "test failed",
        text: "expected 1 to be 2",
      },
    ]);
    repairEdits = null;
    await ci.watchCi(id, "ext7777");
    expect(await current(id)).toMatchObject({
      headSha: "ext8888",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ext8888" } },
    ]);
  });

  test("failCiWatch validates the live PR head before marking CI unknown", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: null,
      ciStatus: "pending",
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    gh.pr.headSha = "ext5555";

    await ci.failCiWatch(id, "aaa1111", new Error("listChecks 500"));
    expect(await current(id)).toMatchObject({
      headSha: "ext5555",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ext5555" } },
    ]);
  });

  test("external push on an already-unverified failed PR resets incident stage and refreshes PR body", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: "aaa1111",
      ciStatus: "failed",
      reproduction: {
        status: "error",
        summary: "No test command configured",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "aaa1111",
        before: null,
        after: null,
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "needs_human" } });
    gh.pr.headSha = "ext6666";

    await prSync.syncOpenPullRequests();
    expect(await current(id)).toMatchObject({
      headSha: "ext6666",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(await stageOf(incidentId)).toBe("pr_open");
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ext6666" } },
    ]);
  });

  test("delayed CI notifications for a superseded head are skipped before delivery", async () => {
    const { id, incidentId } = await fix({
      headSha: "bbb2222",
      ciSha: "bbb2222",
      ciStatus: "passed",
    });
    const inc = await prisma.incident.findUniqueOrThrow({ where: { id: incidentId } });
    const { encryptJson } = await import("../../src/lib/crypto");
    await prisma.notificationChannel.create({
      data: {
        workspaceId: inc.workspaceId,
        type: "webhook",
        name: "hook",
        enabled: true,
        callbackSecret: "secret",
        configEnc: encryptJson({ url: "http://127.0.0.1:1/unreachable" }),
      },
    });
    const { notifyIncident } = await import(
      "../../src/modules/notifications/notifications.service"
    );
    // If delivery were attempted against the unreachable URL it would enqueue a retry or record a notification.
    await notifyIncident(incidentId, "handoff", id, { reason: "ci_failed", headSha: "aaa1111" });
    await notifyIncident(incidentId, "pr_opened", id, { headSha: "aaa1111" });
    expect(await prisma.notification.count({ where: { incidentId } })).toBe(0);
    expect(await jobs()).toEqual([]);

    // Same-SHA CI restart (pending) or failure also suppresses stale pr_opened notifications.
    await prisma.fix.update({
      where: { id },
      data: { ciStatus: "pending", ciSha: null },
    });
    await notifyIncident(incidentId, "pr_opened", id, { headSha: "bbb2222" });
    await prisma.fix.update({
      where: { id },
      data: { ciStatus: "failed", ciSha: "bbb2222" },
    });
    await notifyIncident(incidentId, "pr_opened", id, { headSha: "bbb2222" });
    expect(await prisma.notification.count({ where: { incidentId } })).toBe(0);
    expect(await jobs()).toEqual([]);

    // Ensure incident is open & waiting on PR for the live-PR, restart-race, and client-error checks.
    await prisma.incident.update({
      where: { id: incidentId },
      data: { status: "open", stage: "needs_human" },
    });

    // Transient githubForProject token failure propagates so the job retries instead of bypassing live PR checks.
    githubForProjectError = new Error("GitHub installation token 502");
    await expect(
      notifyIncident(incidentId, "handoff", id, { reason: "ci_failed", headSha: "bbb2222" }),
    ).rejects.toThrow("GitHub installation token 502");
    expect(await prisma.notification.count({ where: { incidentId } })).toBe(0);

    // A same-head CI restart racing during the live GitHub PR lookup aborts stale pr_opened delivery.
    await prisma.incident.update({ where: { id: incidentId }, data: { stage: "pr_open" } });
    await prisma.fix.update({
      where: { id },
      data: { ciStatus: "unknown", ciSha: "bbb2222" },
    });
    gh.pr.headSha = "bbb2222";
    gh.getPullRequest.mockImplementationOnce(async () => {
      await prisma.fix.update({ where: { id }, data: { ciStatus: "pending", ciSha: null } });
      return { merged: false, headSha: "bbb2222", draft: false, state: "open" };
    });
    await notifyIncident(incidentId, "pr_opened", id, { headSha: "bbb2222" });
    expect(await prisma.notification.count({ where: { incidentId } })).toBe(0);
    expect(await jobs()).toEqual([]);

    // Resolved incident suppresses both head-scoped and legacy (no headSha) CI notifications.
    await prisma.fix.update({ where: { id }, data: { ciStatus: "failed", ciSha: "bbb2222" } });
    await prisma.incident.update({
      where: { id: incidentId },
      data: { status: "resolved", stage: "needs_human" },
    });
    await notifyIncident(incidentId, "handoff", id, { reason: "ci_failed", headSha: "bbb2222" });
    await notifyIncident(incidentId, "handoff", id, { reason: "ci_failed" });
    await notifyIncident(incidentId, "pr_opened", id);
    expect(await prisma.notification.count({ where: { incidentId } })).toBe(0);
    expect(await jobs()).toEqual([]);

    // Resolving the incident while channel 1 is delivering stops channel 2 (PagerDuty) from triggering.
    await prisma.incident.update({
      where: { id: incidentId },
      data: { status: "open", stage: "needs_human" },
    });
    gh.pr.headSha = "bbb2222";
    const pdChannel = await prisma.notificationChannel.create({
      data: {
        workspaceId: inc.workspaceId,
        type: "pagerduty",
        name: "pd",
        enabled: true,
        callbackSecret: "pd-secret",
        configEnc: encryptJson({ routingKey: "rk-123" }),
      },
    });
    const { spyOn } = await import("bun:test");
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (url: unknown) => {
      if (String(url).includes("127.0.0.1")) {
        await prisma.incident.update({ where: { id: incidentId }, data: { status: "resolved" } });
        return new Response("ok", { status: 200 });
      }
      throw new Error(`Unexpected delivery to ${String(url)}`);
    }) as unknown as typeof fetch);
    try {
      await notifyIncident(incidentId, "handoff", id, { reason: "ci_failed", headSha: "bbb2222" });
    } finally {
      fetchSpy.mockRestore();
      await prisma.notification.deleteMany({ where: { incidentId } });
      await prisma.notificationChannel.delete({ where: { id: pdChannel.id } });
    }
    expect(await jobs()).toEqual([]);

    // Live GitHub PR check blocks stale ci_failed notifications when GitHub moved ahead before DB sync.
    await prisma.incident.update({
      where: { id: incidentId },
      data: { status: "open", stage: "needs_human" },
    });
    gh.pr.headSha = "ccc3333";
    await notifyIncident(incidentId, "handoff", id, { reason: "ci_failed", headSha: "bbb2222" });
    expect(await prisma.notification.count({ where: { incidentId } })).toBe(0);
    expect(await current(id)).toMatchObject({
      headSha: "ccc3333",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ccc3333" } },
    ]);
  });

  test("dashboard merge sync refreshes PR body and strips chat buttons on already-unverified head moves", async () => {
    const { id, incidentId } = await fix({
      headSha: "aaa1111",
      ciSha: "aaa1111",
      ciStatus: "passed",
      reproduction: {
        status: "error",
        summary: "No test command configured",
        revision: "prod000",
        baseRevision: "base000",
        afterRevision: "aaa1111",
        before: null,
        after: null,
        control: null,
        at: "2026-12-01T00:00:00.000Z",
      },
    });
    const inc = await prisma.incident.update({
      where: { id: incidentId },
      data: { stage: "pr_open" },
    });
    const { encryptJson } = await import("../../src/lib/crypto");
    const ch = await prisma.notificationChannel.create({
      data: {
        workspaceId: inc.workspaceId,
        type: "webhook",
        name: "hook",
        enabled: true,
        callbackSecret: "secret",
        configEnc: encryptJson({ url: "http://127.0.0.1:1/unreachable" }),
      },
    });
    await prisma.notification.create({
      data: {
        channelId: ch.id,
        incidentId,
        fixId: id,
        kind: "pr_opened",
        externalId: "msg-1",
      },
    });
    gh.pr.headSha = "ext4444";

    await expect(service.mergeFix(id, "owner", { syncOnly: true })).rejects.toThrow(
      /^PR #1 changed since CI/,
    );
    expect(await current(id)).toMatchObject({
      headSha: "ext4444",
      ciStatus: "pending",
      ciSha: null,
    });
    expect(gh.updatePullRequestBody).toHaveBeenCalledTimes(1);
    expect(await jobs()).toEqual([
      { type: "watch_ci", payload: { fixId: id, headSha: "ext4444" } },
    ]);
  });
});
