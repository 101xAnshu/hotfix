import { expect, test } from "bun:test";
import type { IncidentDetailDTO, Reproduction } from "@hotfix/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { incidentState } from "../src/modules/incidents/components/badges";
import { outcomeOf } from "../src/modules/incidents/components/outcome-card";
import { PipelineSteps } from "../src/modules/incidents/components/pipeline-steps";

const merged = (status: string) =>
  ({
    status,
    stage: "merged",
    fix: {
      status: "merged",
      prNumber: 3,
      outcome: null,
      deployedRelease: null,
      reproduction: null,
    },
  }) as unknown as IncidentDetailDTO;

test("a merged fix closed by hand reads as closed, not as still waiting", () => {
  expect(outcomeOf(merged("resolved")).title).toBe("Closed");
  expect(outcomeOf(merged("open")).title).toBe("Fix merged, recovery unconfirmed");
});

test("historical rows marked reproduced with a mismatched control show as unverified everywhere", () => {
  const mismatchedControl: Reproduction = {
    status: "reproduced",
    summary: "Reproduced: the regression test failed on abc1234",
    revision: "abc1234",
    revisionSource: "release",
    baseRevision: "head000",
    testPath: "src/cart.test.ts",
    runner: "Docker",
    before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
    control: { status: "failed", runs: [{ exitCode: 1, matched: false }], output: "" },
    after: { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "" },
    at: "2026-12-01T00:00:00.000Z",
  };
  const verifiedControl: Reproduction = {
    ...mismatchedControl,
    control: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
  };
  const makeIncident = (stage: "fix_ready" | "pr_open", reproduction: Reproduction) =>
    ({
      status: "open",
      stage,
      analysis: { id: "a1", status: "completed", manualSteps: [], summary: "Bug" },
      fix: {
        analysisId: "a1",
        status: stage === "pr_open" ? "pr_open" : "ready",
        prNumber: stage === "pr_open" ? 12 : null,
        ciStatus: stage === "pr_open" ? "passed" : null,
        outcome: null,
        deployedRelease: null,
        reproduction,
      },
    }) as unknown as IncidentDetailDTO;

  const readyBad = makeIncident("fix_ready", mismatchedControl);
  expect(incidentState(readyBad).label).toBe("Not verified");
  expect(outcomeOf(readyBad).title).toBe("Fix not verified, so no PR was opened");
  expect(outcomeOf(readyBad).detail).toContain(
    "Original failure not reproduced on the base branch",
  );
  expect(outcomeOf(readyBad).detail).not.toContain("Reproduced:");
  expect(renderToStaticMarkup(PipelineSteps({ incident: readyBad }))).toContain(
    "Reproduced: blocked",
  );

  const prBad = makeIncident("pr_open", mismatchedControl);
  expect(incidentState(prBad).label).toBe("PR open, not verified");
  expect(outcomeOf(prBad).title).toBe("PR #12 is open, but the fix isn't verified");
  expect(outcomeOf(prBad).detail).toBe("Original failure not reproduced on the base branch");
  expect(renderToStaticMarkup(PipelineSteps({ incident: prBad }))).toContain("Reproduced: blocked");

  const prGood = makeIncident("pr_open", verifiedControl);
  expect(incidentState(prGood).label).toBe("PR open");
  expect(outcomeOf(prGood).title).toBe("Verified fix, ready to merge");
  expect(renderToStaticMarkup(PipelineSteps({ incident: prGood }))).toContain("Reproduced: done");
});
