import { expect, test } from "bun:test";
import type { FixDTO, Reproduction, ReproductionRun } from "@hotfix/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { VerificationPanel } from "../src/modules/incidents/components/verification-panel";

const run = (
  status: ReproductionRun["status"],
  runs: [number, boolean][],
  output = "",
): ReproductionRun => ({
  status,
  runs: runs.map(([exitCode, matched]) => ({ exitCode, matched })),
  output,
});

const reproduction: Reproduction = {
  status: "reproduced",
  summary: "Reproduced: the regression test failed on abc1234 with the production error",
  revision: "abc1234def",
  revisionSource: "release",
  baseRevision: "abc1234def",
  testPath: "src/cart.test.ts",
  runner: "Docker",
  before: run("failed", [[1, true]], "TypeError: before"),
  after: run("passed", [[0, false]], "1 passed"),
  control: null,
  at: "2026-12-01T00:00:00.000Z",
};

const render = (r: Partial<Reproduction>) =>
  renderToStaticMarkup(
    <VerificationPanel
      fix={
        {
          reproduction: { ...reproduction, ...r },
          testPath: "src/cart.test.ts",
          testContent: "test()",
          prNumber: null,
          ciStatus: null,
          ciSummary: null,
          ciChecks: [],
        } as unknown as FixDTO
      }
    />,
  );
// The markup splits results into spans; the text is what a person reads.
const text = (html: string) => html.replace(/<[^>]+>/g, "");

test("one run each reads as failed, then passed, without counts", () => {
  const out = text(render({}));
  expect(out).toContain("Reproduced and fixed");
  expect(out).toContain("Before the fixabc1234failed · production error");
  expect(out).toContain("With the fixpassed");
  expect(out).not.toContain("1/1");
  expect(out).not.toContain("On base branch");
  expect(out).not.toContain(reproduction.summary);
});

test("the base branch control shows as its own row and in the test output", () => {
  const html = render({
    baseRevision: "head0001234",
    control: run("failed", [[1, true]], "TypeError: on base"),
  });
  const out = text(html);
  expect(out).toContain("On base branchhead000failed · production error");
  expect(out).toContain("With the fixhead000passed");
  expect(out).toContain("TypeError: on base");
  expect(render({ afterRevision: "fedcba9876" })).toContain("fedcba9");
});

test("a control that fails differently is not verified and says why", () => {
  const summary =
    "Original failure not reproduced on head000: the test failed on abc1234 with the production error, but failed with a different error on head000";
  const out = text(
    render({
      status: "different_failure",
      summary,
      baseRevision: "head0001234",
      control: run("failed", [[1, false]], "SyntaxError: Unexpected token"),
      after: null,
    }),
  );
  expect(out).toContain("Not verified");
  expect(out).toContain("On base branchhead000failed · different error");
  expect(out).toContain("With the fixhead000not run");
  expect(out).toContain(summary);
});

test("rows stored with three runs keep their counts", () => {
  const out = text(
    render({
      baseRevision: undefined,
      before: run("failed", [
        [1, true],
        [1, true],
        [1, true],
      ]),
      after: run("passed", [
        [0, false],
        [0, false],
        [0, false],
      ]),
    }),
  );
  expect(out).toContain("3/3 failed · production error");
  expect(out).toContain("3/3 passed");
});

test("historical flaky runs report production error rather than different error", () => {
  const out = text(
    render({
      status: "flaky",
      summary: "Not reproduced reliably: the test failed with the production error in 1 of 3 runs",
      baseRevision: undefined,
      before: run("failed", [
        [1, true],
        [0, false],
        [0, false],
      ]),
      after: null,
    }),
  );
  expect(out).toContain("Not verified");
  expect(out).toContain("1/3 failed · production error");
  expect(out).not.toContain("different error");
});

test("historical records marked reproduced with a mismatched control show as not verified", () => {
  const out = text(
    render({
      status: "reproduced",
      baseRevision: undefined,
      before: run("failed", [
        [1, true],
        [1, true],
        [1, true],
      ]),
      control: run("failed", [[1, false]]),
      after: run("passed", [
        [0, false],
        [0, false],
        [0, false],
      ]),
    }),
  );
  expect(out).toContain("Not verified");
  expect(out).toContain("On base branchfailed · different error");
  expect(out).toContain("Original failure not reproduced on the base branch");
});

test("stale-base error and legacy partial-pass after runs render as not verified", () => {
  const stale = "Verification is stale: main moved from abc1234 to def5678 after the sandbox run";
  const staleOut = text(render({ status: "error", summary: stale }));
  expect(staleOut).toContain("Not verified");
  expect(staleOut).toContain(stale);

  const partialAfter = text(
    render({
      status: "fix_failed",
      summary: "The patch didn't fix it",
      baseRevision: undefined,
      after: run("failed", [
        [0, false],
        [1, true],
        [1, true],
      ]),
    }),
  );
  expect(partialAfter).toContain("Not verified");
  expect(partialAfter).toContain("1/3 passed");
});
