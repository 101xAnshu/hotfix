import { type Prisma, prisma } from "@hotfix/db";
import {
  type FileEdit,
  type FixDTO,
  isRecheckPending,
  isVerifiedReproduction,
  normalizeReproduction,
  RECHECK_PENDING_PREFIX,
  type Reproduction,
  sameRevision,
} from "@hotfix/shared";
import { applyEdits, suspiciousAdditions, toUnifiedDiff } from "@hotfix/shared/patch";
import { captureForWorkspace } from "../../lib/analytics";
import { logger } from "../../lib/logger";
import { logActivity } from "../activity/activity.service";
import { validateEdits } from "../analysis/analysis.service";
import { buildRepoContext } from "../analysis/context";
import {
  buildCiRepairPrompt,
  buildRepairPrompt,
  buildUserPrompt,
  SYSTEM_PROMPT,
} from "../analysis/prompt";
import { githubForProject } from "../github/github.app";
import type { CiCheck, GithubClient } from "../github/github.client";
import { enqueue } from "../jobs/queue";
import { type ChatTurn, createLlmClient } from "../llm";
import { recheckAfterRepair } from "../sandbox/reproduce";
import { describeSandboxResult } from "../sandbox/runner";
import { runSandboxChecks, sandboxViews } from "../sandbox/sandbox.service";
import { getSecrets } from "../settings/settings.service";
import {
  lockIncident,
  refreshPullRequestBody,
  settleWaitingStage,
  syncExternalHeadChange,
} from "./fixes.service";

/**
 * After Hotfix opens a PR it waits for the repo's own CI. People are only asked to merge once
 * CI passed (or the repo has no CI). On a failure Hotfix tries exactly one corrected patch;
 * a second failure goes to a human. No code runs on Hotfix's side.
 */

export type CiState = NonNullable<FixDTO["ciStatus"]>;

/** Poll interval while CI runs. */
export const CI_POLL_MS = 30_000;
/** If no check shows up within this, the repo has no CI for this branch. */
export const NO_CI_GRACE_MS = 2 * 60_000;
/** Give up waiting after this. */
export const CI_TIMEOUT_MS = 30 * 60_000;
/** Corrected patches Hotfix may push after a CI failure. */
export const MAX_CI_REPAIRS = 1;

const PASSING = new Set(["success", "neutral", "skipped"]);

export interface CheckView {
  name: string;
  state: "pending" | "passed" | "failed";
  url: string | null;
  details: string | null;
}

export function summarizeChecks(checks: CiCheck[]): {
  state: CiState;
  views: CheckView[];
  failed: CiCheck[];
} {
  const views: CheckView[] = [];
  const failed: CiCheck[] = [];
  let pending = 0;
  for (const c of checks) {
    const done = c.status === "completed" || c.status === "done";
    const state = !done ? "pending" : PASSING.has(c.conclusion ?? "") ? "passed" : "failed";
    if (state === "pending") pending++;
    if (state === "failed") failed.push(c);
    views.push({ name: c.name, state, url: c.url, details: c.summary?.slice(0, 500) ?? null });
  }
  const state: CiState =
    checks.length === 0 ? "none" : failed.length ? "failed" : pending ? "pending" : "passed";
  return { state, views, failed };
}

const LOG_HIT = /error|fail|✗|✘|×|expected|received|assert|exception|panic|exit code/i;
/** Lines shown around each hit. */
const LINES_BEFORE_HIT = 2;
const LINES_AFTER_HIT = 3;

/**
 * Useful lines from a CI log: errors, failing tests and assertion output, trimmed.
 * Only the last `max` are kept, so the log is read from the end and reading stops once they're found.
 */
export function interestingLogLines(log: string, max = 60): string {
  // All three hold lines last to first.
  const picked: string[] = [];
  const tail: string[] = [];
  let skipped: string[] = [];
  let before = 0;
  for (let end = log.length; end >= 0 && picked.length < max; ) {
    const newline = end > 0 ? log.lastIndexOf("\n", end - 1) : -1;
    const line = log
      .slice(newline + 1, end)
      // Actions prefixes every line with an ISO timestamp.
      .replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/, "")
      .trimEnd();
    end = newline;
    if (!line || line.startsWith("##[group]") || line.startsWith("##[endgroup]")) continue;
    if (tail.length < max) tail.push(line);
    if (LOG_HIT.test(line)) {
      picked.push(...skipped, line);
      skipped = [];
      before = LINES_BEFORE_HIT;
    } else if (before > 0) {
      picked.push(line);
      before--;
    } else {
      skipped.push(line);
      if (skipped.length > LINES_AFTER_HIT) skipped.shift();
    }
  }
  return (picked.length ? picked : tail).slice(0, max).reverse().join("\n");
}

/** Failure details of the first three failed checks, read from GitHub at the same time. */
export async function describeFailures(
  gh: Pick<GithubClient, "checkAnnotations" | "jobLog">,
  owner: string,
  repo: string,
  failed: CiCheck[],
): Promise<string> {
  const parts = await Promise.all(
    failed.slice(0, 3).map(async (c) => {
      const bits = [`## ${c.name} (${c.conclusion})`];
      if (c.summary) bits.push(c.summary.slice(0, 1500));
      if (c.id) {
        const [annotations, log] = await Promise.all([
          gh.checkAnnotations(owner, repo, c.id).catch(() => []),
          gh.jobLog(owner, repo, c.id),
        ]);
        if (annotations.length) bits.push(annotations.slice(0, 15).join("\n"));
        if (log) bits.push(interestingLogLines(log));
      }
      return bits.join("\n");
    }),
  );
  return parts.join("\n\n").slice(0, 8000);
}

async function loadFix(fixId: string) {
  return prisma.fix.findUnique({
    where: { id: fixId },
    include: { incident: { include: { project: true } }, analysis: true },
  });
}
type LoadedFix = NonNullable<Awaited<ReturnType<typeof loadFix>>>;

export function startCiFields() {
  return {
    ciStatus: "pending",
    ciSha: null,
    ciStartedAt: new Date(),
    ciChecks: [],
    ciSummary: null,
  };
}

export async function startCiWatch(fixId: string, headSha: string, db?: Prisma.TransactionClient) {
  await enqueue("watch_ci", { fixId, headSha }, { delayMs: CI_POLL_MS, db });
}

const CLAIM_TTL_MS = 120_000;

function unclaimed() {
  return {
    OR: [{ actionClaim: null }, { actionClaimAt: { lt: new Date(Date.now() - CLAIM_TTL_MS) } }],
  };
}

function pendingHead(fix: LoadedFix) {
  return {
    id: fix.id,
    status: "pr_open" as const,
    headSha: fix.headSha,
    ciStatus: "pending",
    ...unclaimed(),
  };
}

function hasActiveClaim(fix: { actionClaim: string | null; actionClaimAt: Date | null }): boolean {
  return (
    !!fix.actionClaim &&
    !!fix.actionClaimAt &&
    Date.now() - fix.actionClaimAt.getTime() < CLAIM_TTL_MS
  );
}

class PrCheckError extends Error {}

/** Re-queue CI polling when a guarded update missed only because a temporary claim was active. */
async function deferIfClaimed(fix: LoadedFix): Promise<void> {
  if (!fix.headSha) return;
  const stillPending = await prisma.fix.findFirst({
    where: { id: fix.id, status: "pr_open", headSha: fix.headSha, ciStatus: "pending" },
    select: { id: true },
  });
  if (stillPending) await startCiWatch(fix.id, fix.headSha);
}

/** Confirms the PR is still open on `fix.headSha`; syncs and returns `false` if it moved or closed. */
async function ensureCurrentPrHead(fix: LoadedFix, gh: GithubClient): Promise<boolean> {
  if (!fix.prNumber || !gh.getPullRequest) return true;
  const { project } = fix.incident;
  const pr = await gh.getPullRequest(project.repoOwner, project.repoName, fix.prNumber);
  if (pr.merged || pr.state !== "open") return false;
  if (pr.headSha && !sameRevision(fix.headSha, pr.headSha)) {
    const moved = await syncExternalHeadChange(fix, pr.headSha, gh, {
      ciStatus: "pending",
      ...unclaimed(),
    });
    if (!moved) await deferIfClaimed(fix);
    return false;
  }
  return true;
}

async function finish(
  fix: LoadedFix,
  gh: GithubClient | null,
  state: Exclude<CiState, "pending">,
  summary: string,
) {
  // Re-verify the live PR head right before publishing so external pushes during slow checks or
  // repair diagnosis never produce a stale pass/fail outcome or notification.
  if (gh && !(await ensureCurrentPrHead(fix, gh))) return;
  const incidentId = fix.incidentId;
  // The result and the stage it implies land together, under the incident lock like every
  // other PR change (fix row first, then incident). The stage follows the newest open PR, so
  // CI failing on an older PR doesn't mark an incident whose newer PR is fine, and an incident
  // that moved on (merged, new analysis) is left alone.
  const outcome = await prisma.$transaction(async (tx) => {
    const { count } = await tx.fix.updateMany({
      where: pendingHead(fix),
      data: { ciStatus: state, ciSummary: summary, ciSha: fix.headSha },
    });
    if (!count) return null;
    await lockIncident(tx, incidentId);
    const settled = await settleWaitingStage(tx, incidentId, ["pr_open", "needs_human"]);
    // Only the PR the incident is waiting on speaks for it. CI finishing on an older PR (a newer
    // one is open) or after the incident moved on (merged, recovered, a new analysis) is recorded
    // but sends nothing: a handoff there would page someone, PagerDuty included, for nothing.
    return { current: settled.waiting && settled.newestOpenFixId === fix.id };
  });
  if (!outcome) {
    await deferIfClaimed(fix);
    return;
  }
  captureForWorkspace(fix.incident.workspaceId, "fix_ci_completed", {
    state,
    current: outcome.current,
  });
  await refreshPullRequestBody(fix.id);
  const pr = `PR #${fix.prNumber}`;
  if (!outcome.current) {
    await logActivity(
      incidentId,
      state === "failed" ? "ci.failed" : state === "unknown" ? "ci.unknown" : "ci.passed",
      `CI ${state === "failed" ? "failed" : state === "passed" ? "passed" : "finished"} on ${pr}, which the incident no longer waits on. No one was notified.`,
    );
    return;
  }
  if (state === "failed") {
    await logActivity(incidentId, "ci.failed", `CI failed on ${pr}: needs a human`);
    await enqueue("notify", {
      incidentId,
      fixId: fix.id,
      kind: "handoff",
      reason: "ci_failed",
      headSha: fix.headSha ?? undefined,
    });
    return;
  }
  await logActivity(
    incidentId,
    state === "unknown" ? "ci.unknown" : "ci.passed",
    state === "passed"
      ? `CI passed on ${pr}`
      : state === "unknown"
        ? `CI status unknown on ${pr}: ${summary}`
        : `${pr} is untested: ${summary}`,
  );
  await enqueue("notify", {
    incidentId,
    fixId: fix.id,
    kind: "pr_opened",
    headSha: fix.headSha ?? undefined,
  });
}

export async function failCiWatch(fixId: string, headSha: string | undefined, error: unknown) {
  const fix = await loadFix(fixId);
  if (!fix || (headSha && fix.headSha !== headSha)) return;
  try {
    const gh = await githubForProject(fix.incident.project);
    if (!(await ensureCurrentPrHead(fix, gh))) return;
  } catch {
    // GitHub itself may still be unreachable when all CI watch retries are exhausted;
    // fall through to record CI as unknown on the current head rather than failing silently.
  }
  await finish(
    fix,
    null,
    "unknown",
    `Hotfix couldn't read the CI results: ${(error as Error)?.message ?? error}`,
  );
}

export async function watchCi(fixId: string, headSha?: string): Promise<void> {
  const fix = await loadFix(fixId);
  if (
    fix?.status !== "pr_open" ||
    !fix.headSha ||
    (headSha && fix.headSha !== headSha) ||
    fix.ciStatus !== "pending"
  )
    return;
  if (hasActiveClaim(fix)) {
    await startCiWatch(fixId, fix.headSha);
    return;
  }
  const { project } = fix.incident;
  const gh = await githubForProject(project);
  if (!(await ensureCurrentPrHead(fix, gh))) return;
  const elapsed = Date.now() - (fix.ciStartedAt ?? fix.updatedAt).getTime();

  let checks: CiCheck[];
  try {
    checks = await gh.listChecks(project.repoOwner, project.repoName, fix.headSha);
  } catch (err) {
    if ((err as { status?: number }).status === 403) {
      return finish(
        fix,
        gh,
        "unknown",
        "Hotfix can't read CI results yet (accept the updated permissions of its GitHub App)",
      );
    }
    throw err;
  }
  const { state, views, failed } = summarizeChecks(checks);
  const checksWritten = await prisma.fix.updateMany({
    where: pendingHead(fix),
    data: { ciChecks: views as unknown as Prisma.InputJsonValue },
  });

  if (!checksWritten.count) {
    await deferIfClaimed(fix);
    return;
  }
  const recheckPending = () =>
    isRecheckPending((fix.reproduction as unknown as Reproduction | null) ?? null, fix.headSha);
  if (state === "none") {
    if (elapsed < NO_CI_GRACE_MS || recheckPending()) {
      await startCiWatch(fixId, fix.headSha);
      return;
    }
    // No CI: run the project's own checks in a sandbox, if the user set one up.
    const sandbox = await runSandboxChecks(fix, gh);
    if (!sandbox) return finish(fix, gh, "none", "no CI checks ran on this PR");
    if (!(await ensureCurrentPrHead(fix, gh))) return;
    const { summary, failure } = describeSandboxResult(sandbox.result);
    const sandboxWritten = await prisma.fix.updateMany({
      where: pendingHead(fix),
      data: { ciChecks: sandboxViews(sandbox.result) as unknown as Prisma.InputJsonValue },
    });
    if (!sandboxWritten.count) {
      await deferIfClaimed(fix);
      return;
    }
    if (sandbox.result.status === "passed") return finish(fix, gh, "passed", summary);
    if (sandbox.result.status === "error" || !failure) return finish(fix, gh, "unknown", summary);
    return handleFailure(fix, gh, `Sandbox (${sandbox.runner})`, failure);
  }
  if (state === "pending") {
    if (elapsed < CI_TIMEOUT_MS) {
      await startCiWatch(fixId, fix.headSha);
      return;
    }
    return finish(fix, gh, "failed", "CI didn't finish within 30 minutes");
  }
  if (state === "passed") {
    // Wait for the regression recheck on a repaired head before publishing a merge-ready state.
    if (recheckPending()) {
      await startCiWatch(fixId, fix.headSha);
      return;
    }
    const n = views.length;
    return finish(fix, gh, "passed", `CI passed (${n} check${n === 1 ? "" : "s"})`);
  }

  const failures = await describeFailures(gh, project.repoOwner, project.repoName, failed);
  return handleFailure(fix, gh, failed.map((c) => c.name).join(", "), failures);
}

/** CI (or the sandbox) failed: one corrected patch, then a human. */
async function handleFailure(fix: LoadedFix, gh: GithubClient, names: string, failures: string) {
  if (fix.ciAttempts < MAX_CI_REPAIRS) {
    const repaired = await repairFromCi(fix, gh, failures).catch((err) => {
      if (err instanceof PrCheckError) throw err;
      logger.warn("ci repair failed", { fixId: fix.id, err });
      return `the repair attempt errored (${(err as Error).message})`;
    });
    if (repaired === true) {
      const repairedFix = await prisma.fix.findUnique({ where: { id: fix.id } });
      if (repairedFix?.headSha)
        await recheckAfterRepair(fix.id, repairedFix.headSha).catch((err) =>
          logger.warn("could not re-run the regression test after the repair", { err }),
        );
      await logActivity(
        fix.incidentId,
        "ci.repaired",
        `CI failed (${names}); pushed a corrected patch to PR #${fix.prNumber}`,
      );
      return;
    }
    if (repaired === "pr_changed") return;
    return finish(fix, gh, "failed", `${names} failed; ${repaired}.\n${failures.slice(0, 400)}`);
  }
  return finish(
    fix,
    gh,
    "failed",
    `${names} failed again after one corrected patch.\n${failures.slice(0, 400)}`,
  );
}

/**
 * Ask the model for one corrected patch on top of the PR branch and push it.
 * Returns true when pushed, or why not.
 */
async function repairFromCi(
  fix: LoadedFix,
  gh: GithubClient,
  failures: string,
): Promise<true | "pr_changed" | string> {
  const { incident } = fix;
  const { project } = incident;
  if (!fix.branch) return "the PR branch is unknown";
  const secrets = await getSecrets(incident.workspaceId);
  if (!secrets.llm) return "no AI provider is configured";

  const events = await prisma.event.findMany({
    where: { incidentId: incident.id },
    orderBy: { occurredAt: "desc" },
    take: 6,
  });
  // Context from the PR branch, so the model sees (and edits) the already-patched files.
  const context = await buildRepoContext(
    gh,
    { ...project, defaultBranch: fix.branch },
    (events[0]?.frames as never) ?? [],
    incident.route,
  );
  // Check immediately so a newer branch head is synced before spending tokens or returning early.
  if (fix.headSha && !sameRevision(fix.headSha, context.baseSha)) {
    const moved = await syncExternalHeadChange(fix, context.baseSha, gh, {
      ciStatus: "pending",
      ...unclaimed(),
    });
    if (!moved) await deferIfClaimed(fix);
    return "pr_changed";
  }
  const llm = createLlmClient(secrets.llm);
  const messages: ChatTurn[] = [
    {
      role: "user",
      content: `${buildUserPrompt({ incident, project, events, context, githubAvailable: true })}\n\n${buildCiRepairPrompt({ diff: fix.diff ?? "", failures })}`,
    },
  ];
  let result = await llm.diagnose({ system: SYSTEM_PROMPT, messages });
  if (!result.diagnosis.fix) return "Hotfix thinks the failure isn't caused by its change";
  const fetchFile = (path: string) =>
    gh.getFile(project.repoOwner, project.repoName, path, context.baseSha);
  let check = await validateEdits(result.diagnosis.fix.edits, context, fetchFile);
  if (!check.ok) {
    messages.push({ role: "assistant", content: result.rawText });
    messages.push({ role: "user", content: buildRepairPrompt(check.errors) });
    result = await llm.diagnose({ system: SYSTEM_PROMPT, messages });
    if (!result.diagnosis.fix) return "Hotfix thinks the failure isn't caused by its change";
    check = await validateEdits(result.diagnosis.fix.edits, context, fetchFile);
  }
  if (!check.ok) return `the corrected patch didn't apply (${check.errors[0]})`;
  if (suspiciousAdditions(check.fix.diff).length) return "the corrected patch needs a human review";

  const current: Record<string, string | null> = {};
  for (const f of context.files) current[f.path] = f.content;
  const patched = applyEdits(current, check.fix.edits);
  const claimAt = new Date();
  // Claim the fix before pushing so PR sync / CI pollers don't mistake this commit for an external push.
  const { count: claimed } = await prisma.fix.updateMany({
    where: pendingHead(fix),
    data: { actionClaim: "repair", actionClaimAt: claimAt },
  });
  if (!claimed) {
    await deferIfClaimed(fix);
    return "pr_changed";
  }
  const repairClaim = {
    id: fix.id,
    status: "pr_open" as const,
    headSha: fix.headSha,
    ciStatus: "pending",
    actionClaim: "repair",
    actionClaimAt: claimAt,
  };
  let committed = false;
  let externalHead: string | null = null;
  try {
    if (fix.prNumber && gh.getPullRequest) {
      let pr: Awaited<ReturnType<NonNullable<GithubClient["getPullRequest"]>>>;
      try {
        pr = await gh.getPullRequest(project.repoOwner, project.repoName, fix.prNumber);
      } catch (lookupErr) {
        throw new PrCheckError("Could not verify PR head before repair push", {
          cause: lookupErr,
        });
      }
      if (pr.merged || pr.state !== "open") return "pr_changed";
      if (pr.headSha && !sameRevision(context.baseSha, pr.headSha)) {
        externalHead = pr.headSha;
        return "pr_changed";
      }
    }
    let headSha: string;
    try {
      headSha = await gh.commitFiles({
        owner: project.repoOwner,
        repo: project.repoName,
        baseSha: context.baseSha,
        branch: fix.branch,
        message:
          "fix: address CI failure\n\nHotfix: corrected patch after the first CI run failed.",
        files: patched.map((p) => ({ path: p.path, content: p.after })),
        force: false,
      });
    } catch (err) {
      // A non-fast-forward rejection means an external commit landed after preflight; confirm the
      // live PR head and retry the job if GitHub cannot confirm it rather than failing a stale head.
      if (fix.prNumber && gh.getPullRequest) {
        let latest: Awaited<ReturnType<NonNullable<GithubClient["getPullRequest"]>>>;
        try {
          latest = await gh.getPullRequest(project.repoOwner, project.repoName, fix.prNumber);
        } catch (lookupErr) {
          throw new PrCheckError("Could not verify PR head after repair push failed", {
            cause: lookupErr,
          });
        }
        if (latest.merged || latest.state !== "open") return "pr_changed";
        if (latest.headSha && !sameRevision(context.baseSha, latest.headSha)) {
          externalHead = latest.headSha;
          return "pr_changed";
        }
      }
      throw err;
    }

    // The whole PR as one diff against the base branch.
    const edits = [...((fix.edits as unknown as FileEdit[]) ?? []), ...check.fix.edits];
    const paths = [...new Set(edits.map((e) => e.path))];
    const full = await Promise.all(
      paths.map(async (path) => ({
        path,
        before: await gh.getFile(project.repoOwner, project.repoName, path, project.defaultBranch),
        after: (await gh.getFile(project.repoOwner, project.repoName, path, headSha)) ?? "",
      })),
    );
    const prevRepro = normalizeReproduction(
      (fix.reproduction as unknown as Reproduction | null) ?? null,
    );
    const pendingRepro: Reproduction | undefined =
      fix.testPath && prevRepro?.before && isVerifiedReproduction(prevRepro)
        ? {
            ...prevRepro,
            status: "error",
            after: null,
            afterRevision: headSha,
            summary: `${RECHECK_PENDING_PREFIX} re-running the regression test on ${headSha.slice(0, 7)}`,
            at: new Date().toISOString(),
          }
        : undefined;
    return await prisma.$transaction(async (tx) => {
      const { count } = await tx.fix.updateMany({
        where: repairClaim,
        data: {
          edits: edits as unknown as Prisma.InputJsonValue,
          diff: toUnifiedDiff(full.filter((f) => f.before !== f.after)),
          headSha,
          ...(pendingRepro
            ? { reproduction: pendingRepro as unknown as Prisma.InputJsonValue }
            : {}),
          ciAttempts: { increment: 1 },
          actionClaim: null,
          actionClaimAt: null,
          ...startCiFields(),
        },
      });
      if (!count) return "the PR changed during repair";
      committed = true;
      await startCiWatch(fix.id, headSha, tx);
      return true as const;
    });
  } finally {
    if (!committed)
      await prisma.fix.updateMany({
        where: repairClaim,
        data: { actionClaim: null, actionClaimAt: null },
      });
    if (externalHead) {
      const moved = await syncExternalHeadChange(fix, externalHead, gh, {
        ciStatus: "pending",
        ...unclaimed(),
      });
      if (!moved) await deferIfClaimed(fix);
    }
  }
}
