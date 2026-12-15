import { type Prisma, prisma } from "@hotfix/db";
import {
  allRunsMatched,
  classifyControlFailure,
  type FileEdit,
  isVerifiedReproduction,
  normalizeReproduction,
  RECHECK_PENDING_PREFIX,
  type Reproduction,
  type ReproductionRun,
  sameRevision,
} from "@hotfix/shared";
import { applyEdits, PatchError } from "@hotfix/shared/patch";
import { captureForWorkspace } from "../../lib/analytics";
import { logger } from "../../lib/logger";
import { logActivity } from "../activity/activity.service";
import { shaOf } from "../deploys/deploys.service";
import { refreshPullRequestBody } from "../fixes/fixes.service";
import { githubForProject } from "../github/github.app";
import { type GithubClient, TarballTooLargeError } from "../github/github.client";
import { enqueue } from "../jobs/queue";
import { maxTarballBytes, type SandboxResult, type SandboxRunner, tail } from "./runner";
import { sandboxRunnerFor } from "./sandbox.service";

/** Runs of the regression test per revision: production's, the PR's base, and with the patch. */
export const REPRODUCTION_RUNS = 1;

const PRESERVED_IDENT =
  /(\b(?:reading|setting|attribute|property|module|column|field)\s+)((["'`])(?:(?!\3)[^\n]){0,200}\3)|(fields:\s*)(\([^)\n]{1,400}\))/gi;
const VALUE =
  /(["'`])(?:(?!\1)[^\n]){0,200}\1|\b[0-9a-f]{8}-[0-9a-f-]{27,}\b|\b[0-9a-f]{12,}\b|\bc[a-z0-9]{20,}\b|-?\b\d+(?:\.\d+)?\b/gi;
const NOT_A_MESSAGE_LINE = /^\s*(→|\d+\s|at\s)|\.(?:[cm]?[jt]sx?|py|go|rb):\d|^\s*$/;
// Test titles (passing, failing, or skipped), TAP subtest/assertion descriptions, and source
// excerpts often echo the production error; strip them so only failure output matches.
const NON_ERROR_LINE =
  /^\s*(?:(?:FAIL|FAILED|PASS|PASSED|[✕✖✗✘×●▶✓✔○ℹ]|\((?:fail|pass|skip)\)|---\s*(?:FAIL|PASS):)\s|#\s*Subtest:|(?:not\s+)?ok\s+\d+\b|❯\s+.*\s>\s|(?:[>→❯]\s*)?\d+\s*[|│]|[|│](?:\s|$)|_{3,}\s.*\s_{3,}\s*$|(?:it|test|describe)\s*(?:\.(?:only|skip|todo|each))?\s*\(|(?:[A-Za-z_]\w*Error(?:\s+\[[^\]]+\])?:\s*|error:\s*['"]?)?(?:Got unwanted|Missing expected)\s+(?:exception|rejection)\b)/;
// Lines separating distinct failure blocks so multi-line messages and nearby error-type lookups
// never cross from one failure into another.
const FAILURE_BOUNDARY = /^\s*(?:(?:\.\.\.|---)\s*$|test at\s|stack:\s*\|-?$|actual:\s*$)/;
const EXPLICIT_ERROR_LINE =
  /^\s*(?:actual:\s*|E\s+)?((?:[A-Z]\w*)?(?:Error|Exception))(?:\s+\[[^\]]+\])?\s*:/;
const TAP_ERROR_FIELD = /^\s*error:(?:\s|$)/;
const TAP_ERROR_NAME = /^\s*name:\s*['"]?([A-Za-z_]\w*)['"]?\s*$/;
const TAP_YAML_START = /^\s+---\s*$/;
const TAP_YAML_END = /^\s+\.\.\.\s*$/;
const TAP_ACTUAL_FIELD = /^\s*actual:\s*$/;

type ErrorLine = { text: string; boundary: boolean };

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/**
 * Top-down pass over Node TAP YAML failure blocks (`  ---` ... `  ...`).
 * Maps each line inside a TAP `error:` field or its indented scalar value to that block's
 * authoritative sibling `name:` value, and records scalar body line indices so indented text
 * embedded inside `error: |-` (`name:`, `---`, `...`, `actual:`) is never parsed as YAML syntax.
 */
function parseTapBlocks(rawLines: string[]): {
  tapNameByLine: Map<number, string>;
  inTapErrorScalar: Set<number>;
} {
  const tapNameByLine = new Map<number, string>();
  const inTapErrorScalar = new Set<number>();
  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i]!;
    const explicitStart = TAP_YAML_START.test(line);
    const implicitStart = !explicitStart && indentOf(line) > 0 && TAP_ERROR_FIELD.test(line);
    if (!explicitStart && !implicitStart) {
      i++;
      continue;
    }
    const blockIndent = indentOf(line);
    let segmentErrors: number[] = [];
    let segmentName: string | null = null;
    let inErrorScalar = false;
    const flushSegment = () => {
      if (segmentName) {
        for (const idx of segmentErrors) tapNameByLine.set(idx, segmentName);
      }
      segmentErrors = [];
      segmentName = null;
    };
    if (explicitStart) i++;
    while (i < rawLines.length) {
      const raw = rawLines[i]!;
      if (!raw.trim()) {
        if (inErrorScalar) {
          segmentErrors.push(i);
          inTapErrorScalar.add(i);
        }
        i++;
        continue;
      }
      const ind = indentOf(raw);
      if (ind < blockIndent) break;
      if (ind > blockIndent) {
        if (inErrorScalar) {
          segmentErrors.push(i);
          inTapErrorScalar.add(i);
        }
        i++;
        continue;
      }
      inErrorScalar = false;
      if (TAP_YAML_END.test(raw)) {
        i++;
        break;
      }
      if (TAP_ACTUAL_FIELD.test(raw)) {
        flushSegment();
        i++;
        continue;
      }
      if (TAP_ERROR_FIELD.test(raw)) {
        if (segmentErrors.length && segmentName) flushSegment();
        segmentErrors.push(i);
        inErrorScalar = true;
      } else {
        const nameMatch = TAP_ERROR_NAME.exec(raw);
        if (nameMatch) segmentName = nameMatch[1]!;
      }
      i++;
    }
    flushSegment();
  }
  return { tapNameByLine, inTapErrorScalar };
}

function parseErrorLines(rawLines: string[], inTapErrorScalar: Set<number>): ErrorLine[] {
  return rawLines.map((raw, i) => {
    if (NON_ERROR_LINE.test(raw)) return { text: "", boundary: true };
    if (!inTapErrorScalar.has(i) && FAILURE_BOUNDARY.test(raw)) return { text: "", boundary: true };
    return { text: raw, boundary: false };
  });
}

function stripNonErrorOutput(output: string): string {
  return output
    .split("\n")
    .filter((l) => !NON_ERROR_LINE.test(l))
    .join("\n");
}

type MatchChunk = { text: string; exact: boolean };

function plainChunks(segment: string): MatchChunk[] {
  return segment
    .split(VALUE)
    .filter((part, i) => i % 2 === 0 && part !== undefined)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3)
    .map((text) => ({ text, exact: false }));
}

/**
 * The fixed parts of a message line, with volatile ids, numbers and values cut out, while
 * preserving quoted property/field/column/module identifiers and composite Prisma field lists
 * verbatim (exact case and digits).
 */
function literalChunks(line: string): MatchChunk[] {
  const chunks: MatchChunk[] = [];
  let cursor = 0;
  for (const m of line.matchAll(PRESERVED_IDENT)) {
    const start = m.index ?? 0;
    if (start > cursor) chunks.push(...plainChunks(line.slice(cursor, start)));
    const prefix = (m[1] ?? m[4])!.trim();
    const exact = (m[2] ?? m[5])!;
    if (prefix.length >= 3) chunks.push({ text: prefix, exact: false });
    chunks.push({ text: exact, exact: true });
    cursor = start + m[0].length;
  }
  if (cursor < line.length) chunks.push(...plainChunks(line.slice(cursor)));
  return chunks;
}

function lineMatchesChunks(line: string, chunks: MatchChunk[]): boolean {
  const lower = line.toLowerCase();
  let from = 0;
  for (const chunk of chunks) {
    const at = chunk.exact
      ? line.indexOf(chunk.text, from)
      : lower.indexOf(chunk.text.toLowerCase(), from);
    if (at === -1) return false;
    from = at + chunk.text.length;
  }
  return true;
}

/**
 * Does test output show the production error? Same error type (unless it's plain "Error"),
 * and each meaningful message line appears intact on a single output line, in order.
 */
export function matchesProductionError(
  output: string,
  errorType: string | null,
  message: string,
): boolean {
  const rawLines = output.split("\n");
  const { tapNameByLine, inTapErrorScalar } = parseTapBlocks(rawLines);
  const bodyLines = parseErrorLines(rawLines, inTapErrorScalar);
  const needType = !!errorType && errorType !== "Error";
  const typeRe = needType
    ? new RegExp(`\\b${errorType.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`)
    : null;
  const hasErrorTypeAt = (start: number, _end: number): boolean => {
    if (!typeRe) return true;
    const tapName = tapNameByLine.get(start);
    if (tapName) return tapName === errorType;
    const explicit = EXPLICIT_ERROR_LINE.exec(bodyLines[start]!.text);
    if (explicit && explicit[1] !== errorType) return false;
    if (typeRe.test(bodyLines[start]!.text)) return true;
    for (let j = start - 1; j >= Math.max(0, start - 3); j--) {
      if (bodyLines[j]!.boundary) break;
      const prevTap = TAP_ERROR_NAME.exec(bodyLines[j]!.text);
      if (prevTap) return prevTap[1] === errorType;
      const prevExplicit = EXPLICIT_ERROR_LINE.exec(bodyLines[j]!.text);
      if (prevExplicit) return prevExplicit[1] === errorType;
      if (typeRe.test(bodyLines[j]!.text)) return true;
    }
    return false;
  };
  const lines = message
    .split("\n")
    .filter((l) => !NOT_A_MESSAGE_LINE.test(l))
    .map(literalChunks)
    .filter((chunks) => chunks.reduce((n, c) => n + c.text.length, 0) >= 12)
    .slice(0, 3);
  if (lines.length === 0) {
    const first =
      message
        .split("\n")
        .find((l) => l.trim())
        ?.trim() ?? "";
    return (
      first.length > 0 &&
      bodyLines.some((l, i) => !l.boundary && l.text.includes(first) && hasErrorTypeAt(i, i))
    );
  }
  for (let start = 0; start < bodyLines.length; start++) {
    if (bodyLines[start]!.boundary || !lineMatchesChunks(bodyLines[start]!.text, lines[0]!))
      continue;
    let prev = start;
    let allMatched = true;
    for (let k = 1; k < lines.length; k++) {
      let found = -1;
      const limit = Math.min(bodyLines.length, prev + 11);
      for (let j = prev + 1; j < limit; j++) {
        if (
          bodyLines[j]!.boundary ||
          (!inTapErrorScalar.has(j) &&
            (EXPLICIT_ERROR_LINE.test(bodyLines[j]!.text) ||
              TAP_ERROR_NAME.test(bodyLines[j]!.text)))
        ) {
          break;
        }
        if (lineMatchesChunks(bodyLines[j]!.text, lines[k]!)) {
          found = j;
          break;
        }
      }
      if (found === -1) {
        allMatched = false;
        break;
      }
      prev = found;
    }
    if (allMatched && hasErrorTypeAt(start, prev)) return true;
  }
  return false;
}

/** The HTTP status a failing test received, from vitest, jest or supertest assertion output. */
export function receivedStatuses(output: string): number[] {
  const body = stripNonErrorOutput(output);
  const found: number[] = [];
  for (const re of [
    /expected (\d{3}) to (?:be|equal|deeply equal|strictly equal)\b/g,
    /Received:\s+(\d{3})\b/g,
    /expected \d{3} "[^"]*", got (\d{3})\b/g,
  ])
    for (const m of body.matchAll(re)) found.push(Number(m[1]));
  return found;
}

/**
 * Some production errors only surface as an HTTP status (the app turns them into a 413 or a
 * 502 response), so the test sees the status, not the error. That counts when the test
 * received the exact error status production reported.
 */
export function matchesProductionStatus(output: string, status: number | null | undefined) {
  return !!status && status >= 400 && receivedStatuses(output).includes(status);
}

function statusOf(metadata: unknown): number | null {
  const status = (metadata as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : null;
}

/** Turn a sandbox result into a ReproductionRun. */
export function judgeRun(
  result: SandboxResult,
  errorType: string | null,
  message: string,
  status?: number | null,
): ReproductionRun {
  const tests = result.steps.filter((s) => s.name === "test");
  const setupFailed = result.steps.find((s) => s.name !== "test" && s.exitCode !== 0);
  if (result.status === "error" || setupFailed || tests.length === 0) {
    return {
      status: "error",
      runs: [],
      output: setupFailed?.output ?? "",
      error:
        result.error ??
        (setupFailed
          ? `${setupFailed.name} failed (\`${setupFailed.command}\` exited ${setupFailed.exitCode})`
          : "the project has no test command"),
    };
  }
  // Any uncaught error comes back as a 500, so when production knows which error it was, a 500
  // alone doesn't show it: the test has to hit that error.
  const statusCounts = status !== 500 || !errorType;
  const runs = tests.map((s) => ({
    exitCode: s.exitCode,
    matched:
      s.exitCode !== 0 &&
      (matchesProductionError(s.output, errorType, message) ||
        (statusCounts && matchesProductionStatus(tail(s.output), status))),
  }));
  const shown = tests.find((s) => s.exitCode !== 0) ?? tests[tests.length - 1]!;
  return {
    status: runs.every((r) => r.exitCode === 0) ? "passed" : "failed",
    runs,
    output: tail(shown.output, 40, 3000),
  };
}

const short = (sha: string | null | undefined) => sha?.slice(0, 7) ?? "?";

/**
 * The verdict for a before run, the control on the PR's base when production ran an older
 * commit, and the after run, when there is one.
 */
export function classify(
  before: ReproductionRun,
  after: ReproductionRun | null,
  control?: ReproductionRun | null,
): Pick<Reproduction, "status"> & { detail: string } {
  const n = before.runs.length;
  const matched = before.runs.filter((r) => r.matched).length;
  const passed = before.runs.filter((r) => r.exitCode === 0).length;
  if (before.status === "error" || n === 0)
    return { status: "error", detail: before.error ?? "the run didn't finish" };
  if (passed === n) return { status: "not_reproduced", detail: "the test passed without the fix" };
  if (matched > 0 && matched < n)
    return {
      status: "flaky",
      detail: `the test failed with the production error in ${matched} of ${n} runs`,
    };
  if (matched === 0)
    return {
      status: "different_failure",
      detail: "the test failed, but not with the production error",
    };
  if (control) {
    const controlFailure = classifyControlFailure(control);
    if (controlFailure) return controlFailure;
  }
  if (!after) return { status: "error", detail: "the patched run didn't happen" };
  if (after.status === "error" || after.runs.length === 0)
    return { status: "error", detail: `the patched run didn't finish: ${after.error ?? ""}` };
  const fixed = after.runs.filter((r) => r.exitCode === 0).length;
  if (fixed < after.runs.length)
    return {
      status: "fix_failed",
      detail:
        after.runs.length === 1
          ? "the test still failed with the patch"
          : `the patch made the test pass in ${fixed} of ${after.runs.length} runs`,
    };
  return { status: "reproduced", detail: "" };
}

export function reproductionSummary(
  r: Pick<Reproduction, "status" | "revision" | "testPath"> &
    Partial<Pick<Reproduction, "baseRevision" | "control" | "before" | "after">>,
  detail = "",
) {
  const at = r.revision ? ` on ${short(r.revision)}` : "";
  // The base branch only speaks for the verdict when the production revision reproduced it.
  const base = r.control && r.baseRevision && allRunsMatched(r.before) ? r.baseRevision : null;
  switch (r.status) {
    case "reproduced":
      return r.control && r.baseRevision && !sameRevision(r.baseRevision, r.revision)
        ? `Reproduced: the regression test failed with the production error on ${short(r.revision)} and ${short(r.baseRevision)}, and passed with the patch`
        : `Reproduced: the regression test failed${at} with the production error, and passed with the patch`;
    case "no_sandbox":
      return "Original failure not reproduced (no sandbox configured)";
    case "no_test":
      return "Original failure not reproduced (no regression test was written)";
    case "not_reproduced":
      if (base && r.control?.status === "passed")
        return `Not proven: the regression test failed on ${short(r.revision)} with the production error, but already passes on ${short(base)} without the patch`;
      return `Original failure not reproduced: ${detail}${at}`;
    case "different_failure":
      if (base)
        return `Original failure not reproduced on ${short(base)}: the test failed on ${short(r.revision)} with the production error, but failed with a different error on ${short(base)}`;
      return `Original failure not reproduced: ${detail}${at}`;
    case "flaky":
      if (base) return `Not reproduced reliably on ${short(base)}: ${detail}`;
      return `Not reproduced reliably: ${detail}${at}`;
    case "fix_failed":
      return `Reproduced${at}, but ${detail}`;
    case "error":
      if (base && r.control?.status === "error")
        return `Reproduction didn't finish on ${short(base)}: ${r.control.error ?? detail}`;
      return `Reproduction didn't finish: ${detail}`;
  }
}

/** Only a full reproduction with a passing patch counts as a verified incident fix. */
export function isVerifiedFix(
  r: Pick<Reproduction, "status" | "control"> | null | undefined,
): boolean {
  return isVerifiedReproduction(r);
}

async function loadFix(fixId: string) {
  return prisma.fix.findUnique({
    where: { id: fixId },
    include: {
      incident: {
        include: {
          project: true,
          events: { orderBy: { occurredAt: "desc" }, take: 6 },
        },
      },
    },
  });
}
type LoadedFix = NonNullable<Awaited<ReturnType<typeof loadFix>>>;

/** The revision production ran: the newest event's release when it's a commit, else the default branch. */
export function productionRevision(events: { release: string | null }[]): string | null {
  for (const e of events) {
    const sha = e.release ? shaOf(e.release) : null;
    if (sha) return sha;
  }
  return null;
}

/** A platform release (a Vercel deployment) whose commit Hotfix looked up. */
async function resolvedRevision(projectId: string, events: { release: string | null }[]) {
  const releases = [...new Set(events.map((e) => e.release).filter((r): r is string => !!r))];
  if (!releases.length || !projectId) return null;
  const deploy = await prisma.deploy.findFirst({
    where: {
      projectId,
      release: { in: releases.map((r) => r.trim().slice(0, 120)) },
      sha: { not: null },
    },
    orderBy: { at: "desc" },
    select: { sha: true },
  });
  return deploy?.sha ?? null;
}

/** Throws TarballTooLargeError past the size limit. */
function tarballAt(gh: GithubClient, owner: string, repo: string, ref: string) {
  return gh.downloadTarball(owner, repo, ref, maxTarballBytes());
}

/**
 * Prove the bug, then prove the fix:
 *  1. the model's regression test on the revision production ran must fail with the production
 *     error;
 *  2. when production ran an older commit, the test must still fail with the production error
 *     on the PR's base without the patch (else the base already fixed it, or broke differently);
 *  3. the same test with the patch applied (on the PR's base) must pass.
 */
export async function runReproduction(
  fix: LoadedFix,
  gh: GithubClient,
  runner: SandboxRunner,
): Promise<Reproduction> {
  const { incident } = fix;
  const { project } = incident;
  const testPath = fix.testPath!;
  const test = { path: testPath, content: fix.testContent ?? "" };
  const commands = { install: project.checkInstall, build: null, test: project.checkTest };
  const owner = project.repoOwner;
  const repo = project.repoName;
  const message = incident.events[0]?.message ?? incident.message;
  const errorType = incident.events[0]?.errorType ?? incident.errorType;
  const prodStatus = statusOf(incident.events[0]?.metadata);

  const head = await gh.getBranchSha(owner, repo, project.defaultBranch);
  let revision =
    productionRevision(incident.events) ?? (await resolvedRevision(project.id, incident.events));
  let revisionSource: Reproduction["revisionSource"] = "release";
  let tarball: ArrayBuffer | null = null;
  if (revision) {
    tarball = await tarballAt(gh, owner, repo, revision).catch((err) => {
      // The default branch would be just as large.
      if (err instanceof TarballTooLargeError) throw err;
      logger.info("release isn't a commit in the repo", { revision, err });
      return null;
    });
  }
  if (!tarball) {
    revision = head;
    revisionSource = "default_branch";
    tarball = await tarballAt(gh, owner, repo, head);
  }

  const beforeResult = await runner.run({
    tarball,
    commands,
    changedFiles: [testPath],
    overlay: [test],
    testRuns: REPRODUCTION_RUNS,
  });
  const before = judgeRun(beforeResult, errorType, message, prodStatus);
  let after: ReproductionRun | null = null;
  let control: ReproductionRun | null = null;
  if (allRunsMatched(before)) {
    // Reproduced: apply the patch on the PR's base and run the same test.
    const edits = fix.edits as unknown as FileEdit[];
    const files: Record<string, string | null> = {};
    for (const path of new Set(edits.map((e) => e.path)))
      files[path] = await gh.getFile(owner, repo, path, head);
    let patched: { path: string; after: string }[];
    try {
      patched = applyEdits(files, edits);
    } catch (err) {
      if (!(err instanceof PatchError)) throw err;
      after = {
        status: "error",
        runs: [],
        output: "",
        error: `the patch no longer applies (${err.message})`,
      };
      patched = [];
    }
    // Production ran an older commit: the test must still fail on the PR's base without the
    // patch, with the production error, or the patch can't take the credit for the fix.
    if (!after && !sameRevision(revision, head)) {
      const headTarball = await tarballAt(gh, owner, repo, head);
      control = judgeRun(
        await runner.run({
          tarball: headTarball,
          commands,
          changedFiles: [testPath],
          overlay: [test],
          testRuns: REPRODUCTION_RUNS,
        }),
        errorType,
        message,
        prodStatus,
      );
      tarball = headTarball;
    }
    if (!after && (!control || allRunsMatched(control))) {
      const afterResult = await runner.run({
        tarball,
        commands,
        changedFiles: [testPath],
        overlay: [...patched.map((p) => ({ path: p.path, content: p.after })), test],
        testRuns: REPRODUCTION_RUNS,
      });
      after = judgeRun(afterResult, errorType, message, prodStatus);
    }
  }
  const verdict = classify(before, after, control);
  return {
    status: verdict.status,
    summary: reproductionSummary(
      { status: verdict.status, revision, testPath, baseRevision: head, before, after, control },
      verdict.detail,
    ),
    revision,
    revisionSource,
    baseRevision: head,
    testPath,
    runner: runner.name,
    before,
    after,
    control,
    at: new Date().toISOString(),
  };
}

function skipped(status: "no_sandbox" | "no_test"): Reproduction {
  return {
    status,
    summary: reproductionSummary({ status, revision: null, testPath: null }),
    revision: null,
    revisionSource: null,
    testPath: null,
    runner: null,
    before: null,
    after: null,
    at: new Date().toISOString(),
  };
}

/**
 * Job: reproduce, store the result, then either open the PR (verified and auto-open allowed) or
 * hand the incident to a human.
 */
export async function reproduceFix(fixId: string): Promise<void> {
  const fix = await loadFix(fixId);
  if (fix?.status !== "ready") return;
  const { incident } = fix;
  const { project } = incident;
  const runner = project.checkTest ? await sandboxRunnerFor(incident.workspaceId) : null;

  let reproduction: Reproduction;
  if (!fix.testPath || !fix.testContent) reproduction = skipped("no_test");
  else if (!runner) reproduction = skipped("no_sandbox");
  else {
    await logActivity(
      incident.id,
      "fix.ready",
      `Reproducing the failure in a sandbox (${runner.name}) before opening a PR`,
    );
    const gh = await githubForProject(project);
    reproduction = await runReproduction(fix, gh, runner);
  }

  const verified = isVerifiedFix(reproduction);
  const openNow = verified && fix.autoOpen;
  const stored = await prisma.$transaction(async (tx) => {
    const { count } = await tx.fix.updateMany({
      where: { id: fix.id, status: "ready" },
      data: { reproduction: reproduction as unknown as Prisma.InputJsonValue },
    });
    if (!count) return false;
    const { count: waiting } = await tx.incident.updateMany({
      where: { id: incident.id, status: "open", stage: "reproducing" },
      data: { stage: openNow ? "fixing" : "fix_ready" },
    });
    await logActivity(
      incident.id,
      verified ? "fix.reproduced" : "fix.not_reproduced",
      reproduction.summary,
      { db: tx },
    );
    // Resolved or ignored while the sandbox ran: keep the result, rest at "fix_ready" so nothing
    // is left spinning if it is reopened, and open no PR and send nothing. A stage something
    // else set meanwhile (a new analysis) is left alone.
    if (!waiting) {
      await tx.incident.updateMany({
        where: { id: incident.id, stage: "reproducing" },
        data: { stage: "fix_ready" },
      });
      return true;
    }
    if (openNow) await enqueue("open_pull_request", { fixId: fix.id }, { db: tx });
    else
      await enqueue(
        "notify",
        verified && !project.autoOpenPr
          ? { incidentId: incident.id, kind: "diagnosed", fixId: fix.id }
          : {
              incidentId: incident.id,
              kind: "handoff",
              fixId: fix.id,
              // Verified but not opened: the analysis held it (evidence or risky additions).
              reason: verified ? "held" : "not_reproduced",
            },
        { db: tx },
      );
    return true;
  });
  if (!stored) logger.info("fix changed during reproduction", { fixId });
  else
    captureForWorkspace(incident.workspaceId, "fix_reproduction_completed", {
      status: reproduction.status,
      verified,
    });
}

/**
 * After a corrected patch was pushed to the PR: run the regression test again on the new head
 * (which carries the test and both patches), so "with the fix" describes the code in the PR.
 */
export async function recheckAfterRepair(fixId: string, headSha: string): Promise<void> {
  const fix = await loadFix(fixId);
  const previous = normalizeReproduction(
    (fix?.reproduction as unknown as Reproduction | null) ?? null,
  );
  const pendingRecheck =
    !!previous &&
    previous.status === "error" &&
    previous.after === null &&
    sameRevision(previous.afterRevision, headSha) &&
    previous.summary.startsWith(RECHECK_PENDING_PREFIX) &&
    (!previous.control || allRunsMatched(previous.control));
  if (!fix?.testPath || !previous?.before || (!isVerifiedReproduction(previous) && !pendingRecheck))
    return;
  if (isVerifiedReproduction(previous)) {
    // Invalidate the previous head's proof before running the sandbox so concurrent CI cannot
    // publish the old verified state while this recheck is still in flight.
    const pending: Reproduction = {
      ...previous,
      status: "error",
      after: null,
      afterRevision: headSha,
      summary: `${RECHECK_PENDING_PREFIX} re-running the regression test on ${short(headSha)}`,
      at: new Date().toISOString(),
    };
    const { count } = await prisma.fix.updateMany({
      where: { id: fix.id, headSha },
      data: { reproduction: pending as unknown as Prisma.InputJsonValue },
    });
    if (!count) return;
  }
  const { incident } = fix;
  const { project } = incident;
  const runner = project.checkTest ? await sandboxRunnerFor(incident.workspaceId) : null;
  let after: ReproductionRun;
  try {
    if (!runner) throw new Error("no sandbox is configured anymore");
    const gh = await githubForProject(project);
    const result = await runner.run({
      tarball: await tarballAt(gh, project.repoOwner, project.repoName, headSha),
      commands: { install: project.checkInstall, build: null, test: project.checkTest },
      changedFiles: [fix.testPath],
      testRuns: REPRODUCTION_RUNS,
    });
    after = judgeRun(
      result,
      incident.events[0]?.errorType ?? incident.errorType,
      incident.events[0]?.message ?? incident.message,
      statusOf(incident.events[0]?.metadata),
    );
  } catch (err) {
    // The old "passes with the patch" was about the previous patch; it can't stand for this one.
    logger.warn("could not re-run the regression test after the repair", { fixId, err });
    after = {
      status: "error",
      runs: [],
      output: "",
      error: `couldn't re-run it on the corrected patch (${(err as Error).message})`,
    };
  }
  const verdict = classify(previous.before, after, previous.control);
  const reproduction: Reproduction = {
    ...previous,
    after,
    afterRevision: headSha,
    status: verdict.status,
    summary: reproductionSummary({ ...previous, after, status: verdict.status }, verdict.detail),
    at: new Date().toISOString(),
  };
  const { count } = await prisma.fix.updateMany({
    where: { id: fix.id, headSha },
    data: { reproduction: reproduction as unknown as Prisma.InputJsonValue },
  });
  if (!count) return;
  if (fix.prNumber) await refreshPullRequestBody(fix.id);
  if (verdict.status !== "reproduced" && fix.prNumber)
    await githubForProject(project)
      .then((gh) =>
        gh.addLabels(project.repoOwner, project.repoName, fix.prNumber!, [
          "incident-fix-unverified",
        ]),
      )
      .catch(() => {});
  if (verdict.status !== "reproduced")
    await logActivity(
      incident.id,
      "fix.not_reproduced",
      `After the CI repair: ${reproduction.summary}`,
    );
}
