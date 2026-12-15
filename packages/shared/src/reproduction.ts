import type { Reproduction, ReproductionRun } from "./types";

/** Do two commit references name the same commit (including abbreviated prefixes >= 7 chars)? */
export function sameRevision(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x === y || (x.length >= 7 && y.startsWith(x)) || (y.length >= 7 && x.startsWith(y));
}

export function allRunsMatched(run: ReproductionRun | null | undefined): boolean {
  return (
    !!run && run.status === "failed" && run.runs.length > 0 && run.runs.every((r) => r.matched)
  );
}

/**
 * Only a reproduction whose status is "reproduced" and whose base-branch control (when present)
 * also failed with the production error counts as verified. Guards against older stored rows
 * written before control runs had to match production.
 */
export function isVerifiedReproduction(
  r: Pick<Reproduction, "status" | "control"> | null | undefined,
): boolean {
  if (r?.status !== "reproduced") return false;
  if (r.control && !allRunsMatched(r.control)) return false;
  return true;
}

/** Verdict for a failed/mismatched control run on the PR base. */
export function classifyControlFailure(control: ReproductionRun): {
  status: Extract<
    Reproduction["status"],
    "error" | "not_reproduced" | "flaky" | "different_failure"
  >;
  detail: string;
} | null {
  const n = control.runs.length;
  const matched = control.runs.filter((r) => r.matched).length;
  if (control.status === "error" || n === 0)
    return {
      status: "error",
      detail: control.error
        ? `the base branch check didn't finish: ${control.error}`
        : "the base branch check didn't finish",
    };
  if (control.runs.every((r) => r.exitCode === 0))
    return {
      status: "not_reproduced",
      detail: "the test already passed on the base branch without the patch",
    };
  if (matched > 0 && matched < n)
    return {
      status: "flaky",
      detail: `the test failed with the production error in ${matched} of ${n} runs on the base branch`,
    };
  if (matched === 0)
    return {
      status: "different_failure",
      detail: "the test failed with a different error on the base branch",
    };
  return null;
}

export const RECHECK_PENDING_PREFIX = "Verification pending:";

/**
 * Normalize a stored Reproduction so historical rows written before control runs had to match
 * production never leak a "reproduced" verdict or stale summary to API, UI, or notifications.
 */
export function normalizeReproduction(
  r: Reproduction | null | undefined,
  headSha?: string | null,
): Reproduction | null {
  if (!r) return null;
  if (r.status === "reproduced" && r.control) {
    const failure = classifyControlFailure(r.control);
    if (failure) {
      const base = r.baseRevision ? r.baseRevision.slice(0, 7) : "the base branch";
      return {
        ...r,
        status: failure.status,
        summary: `Original failure not reproduced on ${base}: ${failure.detail}`,
      };
    }
  }
  if (
    r.status === "reproduced" &&
    r.afterRevision &&
    headSha &&
    !sameRevision(r.afterRevision, headSha)
  ) {
    return {
      ...r,
      status: "error",
      summary: `Verification is stale: PR head moved from ${r.afterRevision.slice(0, 7)} to ${headSha.slice(0, 7)} after the sandbox run`,
    };
  }
  return r;
}

/** True while a CI-repair regression recheck is still running for this PR head. */
export function isRecheckPending(
  r: Reproduction | null | undefined,
  headSha: string | null | undefined,
  maxAgeMs = 5 * 60_000,
): boolean {
  if (!r || !headSha) return false;
  if (
    r.status !== "error" ||
    r.after !== null ||
    !sameRevision(r.afterRevision, headSha) ||
    !r.summary.startsWith(RECHECK_PENDING_PREFIX)
  )
    return false;
  const age = Date.now() - Date.parse(r.at);
  return Number.isFinite(age) && age < maxAgeMs;
}
