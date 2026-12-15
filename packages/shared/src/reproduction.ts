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
