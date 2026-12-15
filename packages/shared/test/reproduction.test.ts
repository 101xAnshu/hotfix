import { describe, expect, test } from "bun:test";
import {
  allRunsMatched,
  classifyControlFailure,
  isRecheckPending,
  isVerifiedReproduction,
  normalizeReproduction,
  RECHECK_PENDING_PREFIX,
  type Reproduction,
  type ReproductionRun,
  sameRevision,
} from "../src/index";

const run = (
  status: ReproductionRun["status"],
  runs: [number, boolean][],
  error?: string,
): ReproductionRun => ({
  status,
  runs: runs.map(([exitCode, matched]) => ({ exitCode, matched })),
  output: "",
  ...(error ? { error } : {}),
});

const baseRepro = (overrides: Partial<Reproduction> = {}): Reproduction => ({
  status: "reproduced",
  summary: "Reproduced",
  revision: "abc1234def567890",
  revisionSource: "release",
  baseRevision: "abc1234def567890",
  testPath: "src/cart.test.ts",
  runner: "Fake",
  before: run("failed", [[1, true]]),
  after: run("passed", [[0, false]]),
  control: null,
  at: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

describe("sameRevision", () => {
  const full = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";

  test("matches identical SHAs case-insensitively", () => {
    expect(sameRevision(full, full)).toBe(true);
    expect(sameRevision(full.toUpperCase(), full)).toBe(true);
  });

  test("matches abbreviated prefixes of 7+ chars in either direction", () => {
    expect(sameRevision(full.slice(0, 7), full)).toBe(true);
    expect(sameRevision(full, full.slice(0, 12).toUpperCase())).toBe(true);
  });

  test("rejects prefixes shorter than 7 chars, missing values, and different commits", () => {
    expect(sameRevision(full.slice(0, 6), full)).toBe(false);
    expect(sameRevision(null, full)).toBe(false);
    expect(sameRevision(full, undefined)).toBe(false);
    expect(sameRevision("", "")).toBe(false);
    expect(sameRevision("a1b2c3d0", full)).toBe(false);
  });
});

describe("allRunsMatched", () => {
  test("requires failed status with at least one run and every run matched", () => {
    expect(allRunsMatched(null)).toBe(false);
    expect(allRunsMatched(undefined)).toBe(false);
    expect(allRunsMatched(run("passed", [[0, false]]))).toBe(false);
    expect(allRunsMatched(run("error", []))).toBe(false);
    expect(allRunsMatched(run("failed", []))).toBe(false);
    expect(allRunsMatched(run("failed", [[1, false]]))).toBe(false);
    expect(
      allRunsMatched(
        run("failed", [
          [1, true],
          [1, true],
          [0, false],
        ]),
      ),
    ).toBe(false);
    expect(allRunsMatched(run("failed", [[1, true]]))).toBe(true);
    expect(
      allRunsMatched(
        run("failed", [
          [1, true],
          [1, true],
          [1, true],
        ]),
      ),
    ).toBe(true);
  });
});

describe("isVerifiedReproduction", () => {
  test("accepts reproduced with no control or a fully matched control", () => {
    expect(isVerifiedReproduction(baseRepro({ control: null }))).toBe(true);
    expect(isVerifiedReproduction(baseRepro({ control: undefined }))).toBe(true);
    expect(isVerifiedReproduction(baseRepro({ control: run("failed", [[1, true]]) }))).toBe(true);
  });

  test("rejects missing, non-reproduced, or mismatched control records", () => {
    expect(isVerifiedReproduction(null)).toBe(false);
    expect(isVerifiedReproduction(undefined)).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ status: "not_reproduced" }))).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ status: "different_failure" }))).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ status: "fix_failed" }))).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ status: "error" }))).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ control: run("failed", [[1, false]]) }))).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ control: run("passed", [[0, false]]) }))).toBe(false);
    expect(isVerifiedReproduction(baseRepro({ control: run("error", [], "timeout") }))).toBe(false);
    expect(
      isVerifiedReproduction(
        baseRepro({
          control: run("failed", [
            [1, true],
            [0, false],
            [0, false],
          ]),
        }),
      ),
    ).toBe(false);
  });
});

describe("classifyControlFailure", () => {
  test("returns null when every control run matched the production error", () => {
    expect(classifyControlFailure(run("failed", [[1, true]]))).toBeNull();
  });

  test("distinguishes sandbox errors, passes, flaky runs, and different failures", () => {
    expect(classifyControlFailure(run("error", [], "container killed"))).toEqual({
      status: "error",
      detail: "the base branch check didn't finish: container killed",
    });
    expect(classifyControlFailure(run("error", []))).toEqual({
      status: "error",
      detail: "the base branch check didn't finish",
    });
    expect(classifyControlFailure(run("passed", [[0, false]]))).toEqual({
      status: "not_reproduced",
      detail: "the test already passed on the base branch without the patch",
    });
    expect(
      classifyControlFailure(
        run("failed", [
          [1, true],
          [0, false],
          [0, false],
        ]),
      ),
    ).toEqual({
      status: "flaky",
      detail: "the test failed with the production error in 1 of 3 runs on the base branch",
    });
    expect(classifyControlFailure(run("failed", [[1, false]]))).toEqual({
      status: "different_failure",
      detail: "the test failed with a different error on the base branch",
    });
  });
});

describe("normalizeReproduction", () => {
  test("downgrades historical reproduced rows with mismatched control runs", () => {
    const legacy = baseRepro({
      baseRevision: "head0001234",
      control: run("failed", [[1, false]]),
    });
    expect(normalizeReproduction(legacy)).toMatchObject({
      status: "different_failure",
      summary:
        "Original failure not reproduced on head000: the test failed with a different error on the base branch",
    });
    expect(normalizeReproduction(baseRepro())).toEqual(baseRepro());
    expect(normalizeReproduction(null)).toBeNull();
  });

  test("downgrades reproduced rows whose afterRevision no longer matches the PR head", () => {
    const repaired = baseRepro({ afterRevision: "bbb2222111" });
    expect(normalizeReproduction(repaired, "bbb2222")).toEqual(repaired);
    expect(normalizeReproduction(repaired, "ddd4444999")).toMatchObject({
      status: "error",
      summary: "Verification is stale: PR head moved from bbb2222 to ddd4444 after the sandbox run",
    });
  });
});

describe("isRecheckPending", () => {
  test("matches only recent pending rechecks for the active PR head", () => {
    const pending = baseRepro({
      status: "error",
      after: null,
      afterRevision: "repair111",
      summary: `${RECHECK_PENDING_PREFIX} re-running the regression test on repair1`,
      at: new Date().toISOString(),
    });
    expect(isRecheckPending(pending, "repair111")).toBe(true);
    expect(isRecheckPending(pending, "repair222")).toBe(false);
    expect(isRecheckPending({ ...pending, after: run("passed", [[0, false]]) }, "repair111")).toBe(
      false,
    );
    expect(
      isRecheckPending(
        { ...pending, at: new Date(Date.now() - 10 * 60_000).toISOString() },
        "repair111",
      ),
    ).toBe(false);
  });
});
