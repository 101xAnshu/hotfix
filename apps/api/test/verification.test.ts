import { describe, expect, test } from "bun:test";
import type { Reproduction } from "@hotfix/shared";
import {
  handoffReasonWithoutPatch,
  validateRegressionTest,
} from "../src/modules/analysis/analysis.service";
import { closestTest, relativeImports, TEST_FILE } from "../src/modules/analysis/context";
import {
  alternateTestPath,
  mergeBlockedReason,
  verificationSection,
} from "../src/modules/fixes/fixes.service";
import { countsAsRecurrence, sameRoute } from "../src/modules/fixes/verify";
import { toFixDTO } from "../src/modules/incidents/incidents.mapper";
import { incidentTitle } from "../src/modules/ingest/ingest.service";
import { buildMessage } from "../src/modules/notifications/message";
import { pagerDutyAction } from "../src/modules/notifications/senders/pagerduty";
import { DockerRunner } from "../src/modules/sandbox/docker";
import { E2BRunner, type E2BSandbox } from "../src/modules/sandbox/e2b";
import {
  classify,
  isVerifiedFix,
  judgeRun,
  matchesProductionError,
  matchesProductionStatus,
  productionRevision,
  runReproduction,
} from "../src/modules/sandbox/reproduce";
import {
  runSteps,
  type SandboxResult,
  type SandboxRunInput,
  type SandboxSession,
} from "../src/modules/sandbox/runner";

const step = (exitCode: number, output = "") => ({
  name: "test" as const,
  command: "vitest run x",
  exitCode,
  output,
  ms: 1,
});
const result = (...steps: ReturnType<typeof step>[]): SandboxResult => ({
  status: steps.every((s) => s.exitCode === 0) ? "passed" : "failed",
  steps,
  durationMs: 1,
});

const TYPE_ERROR = "Cannot read properties of null (reading 'line1')";
const OUT_TYPE_ERROR = `FAIL src/checkout.regression.test.ts
TypeError: Cannot read properties of null (reading 'line1')
 ❯ shippingLabel src/checkout.ts:41:28`;

describe("reproduction: matching the production error", () => {
  test("same type and message, ids and numbers aside", () => {
    expect(matchesProductionError(OUT_TYPE_ERROR, "TypeError", TYPE_ERROR)).toBe(true);
    expect(
      matchesProductionError(
        "Error: Order cm1abcdefghijklmnopqrstu not found after 3 tries",
        "Error",
        "Order cm9zzzzzzzzzzzzzzzzzzzzz not found after 1 tries",
      ),
    ).toBe(true);
  });

  test("colored test output still matches once the colors are gone", async () => {
    const { tail } = await import("../src/modules/sandbox/runner");
    const colored =
      "\u001b[31mTypeError\u001b[39m: Cannot read properties of null (reading 'line1')";
    expect(matchesProductionError(tail(colored), "TypeError", TYPE_ERROR)).toBe(true);
  });

  test("a different error type or message is not a reproduction", () => {
    expect(matchesProductionError(OUT_TYPE_ERROR, "RangeError", TYPE_ERROR)).toBe(false);
    expect(
      matchesProductionError(
        "TypeError: Cannot find module './checkout' imported from test",
        "TypeError",
        TYPE_ERROR,
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        "AssertionError: expected 3 to be 4",
        null,
        "Unique constraint failed on the fields: (`provider_event_id`)",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        "TypeError: Cannot read properties of null (reading 'email')",
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        "FAIL cart.test.ts > avoids TypeError: Cannot read properties of null (reading 'line1')\nSyntaxError: Unexpected token",
        "TypeError",
        TYPE_ERROR,
      ),
    ).toBe(false);
  });

  test("preserves quoted property, field, column, and module identifiers while ignoring dynamic values", () => {
    const pairs: [string, string, string][] = [
      [
        "TypeError",
        "Cannot set properties of undefined (setting 'total')",
        "TypeError: Cannot set properties of undefined (setting 'tax')",
      ],
      [
        "AttributeError",
        "'NoneType' object has no attribute 'user'",
        "AttributeError: 'NoneType' object has no attribute 'account'",
      ],
      ["Error", "Cannot find module './auth'", "Error: Cannot find module './billing'"],
      [
        "Error",
        'column "email" of relation "users" does not exist',
        'Error: column "phone" of relation "users" does not exist',
      ],
      [
        "PrismaClientKnownRequestError",
        "Unique constraint failed on the fields: (`email`)",
        "PrismaClientKnownRequestError: Unique constraint failed on the fields: (`orderId`)",
      ],
      [
        "PrismaClientKnownRequestError",
        "Unique constraint failed on the fields: (`tenantId`,`email`)",
        "PrismaClientKnownRequestError: Unique constraint failed on the fields: (`tenantId`,`phone`)",
      ],
    ];
    for (const [type, prod, other] of pairs) {
      expect(matchesProductionError(`${type}: ${prod}`, type, prod)).toBe(true);
      expect(matchesProductionError(other, type, prod)).toBe(false);
    }
    // Dynamic quoted values outside property/module/field positions still normalize.
    expect(
      matchesProductionError(
        "Error: Missing cart 'cart_99999' for tenant 'tenant_b'",
        "Error",
        "Missing cart 'cart_12345' for tenant 'tenant_a'",
      ),
    ).toBe(true);
  });

  test("preserves exact case and numeric keys in quoted property names", () => {
    expect(
      matchesProductionError(
        "TypeError: Cannot read properties of null (reading 'Name')",
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        "TypeError: Cannot read properties of null (reading '1')",
        "TypeError",
        "Cannot read properties of null (reading '0')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        "TypeError: Cannot read properties of null (reading '0')",
        "TypeError",
        "Cannot read properties of null (reading '0')",
      ),
    ).toBe(true);
  });

  test("strips test runner headers, Node TAP lines, and source excerpts without hiding real errors", () => {
    for (const prefix of ["FAIL ", "FAILED ", "✕ ", "✖ ", "✗ ", "✘ ", "× ", "● ", "(fail) "]) {
      const header = `${prefix}avoids TypeError: ${TYPE_ERROR}`;
      expect(
        matchesProductionError(`${header}\nSyntaxError: Unexpected token`, "TypeError", TYPE_ERROR),
      ).toBe(false);
      expect(
        matchesProductionError(`${header}\nTypeError: ${TYPE_ERROR}`, "TypeError", TYPE_ERROR),
      ).toBe(true);
    }
    const nodeTap = [
      `# Subtest: avoids TypeError: ${TYPE_ERROR}`,
      `not ok 1 - avoids TypeError: ${TYPE_ERROR}`,
      "  ---",
      "  error: |-",
      "    SyntaxError: Unexpected token",
    ].join("\n");
    expect(matchesProductionError(nodeTap, "TypeError", TYPE_ERROR)).toBe(false);

    const jestExcerpt = [
      `  12 | test("avoids TypeError: ${TYPE_ERROR}", () => {`,
      "> 13 |   throw new SyntaxError('bad');",
      "     |   ^",
      "SyntaxError: bad",
    ].join("\n");
    expect(matchesProductionError(jestExcerpt, "TypeError", TYPE_ERROR)).toBe(false);

    // HTTP status matching also ignores test titles and source excerpts.
    expect(
      matchesProductionStatus(
        '# Subtest: expected 502 to be 200\nnot ok 1 - expected 502 to be 200\n  12 | it("expected 502 to be 200", () => {})\nSyntaxError: bad',
        502,
      ),
    ).toBe(false);
    expect(
      matchesProductionStatus(
        "# Subtest: cart returns 200\nAssertionError: expected 502 to be 200",
        502,
      ),
    ).toBe(true);
  });

  test("never stitches parts from two separate failures and ignores passing titles or assertion descriptions", () => {
    // Two separate TypeErrors: neither matches null + 'name' on its own.
    expect(
      matchesProductionError(
        [
          "TypeError: Cannot read properties of null (reading 'Name')",
          "TypeError: Cannot read properties of undefined (reading 'name')",
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);

    // Different error type on the matching message line.
    expect(
      matchesProductionError(
        [
          "TypeError: unrelated failure",
          "RangeError: Cannot read properties of null (reading 'name')",
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);

    // Node spec reporter passing title followed by unrelated failing test.
    expect(
      matchesProductionError(
        [
          "✔ avoids TypeError: Cannot read properties of null (reading 'name')",
          "✖ second input",
          "  SyntaxError: other",
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);

    // Passing test title containing HTTP status phrase.
    expect(
      matchesProductionStatus(
        "✔ expected 413 to be 200\n✖ second input\n  SyntaxError: other",
        413,
      ),
    ).toBe(false);

    // Node TAP and Node spec assert.doesNotThrow description lines.
    expect(
      matchesProductionError(
        [
          "Got unwanted exception: prevents TypeError: Cannot read properties of null (reading 'name')",
          'Actual message: "other"',
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    const nodeSpecDoesNotThrow = [
      "✖ cart (1.3ms)",
      "  AssertionError [ERR_ASSERTION]: Got unwanted exception: prevents TypeError: Cannot read properties of null (reading 'name')",
      '  Actual message: "bad"',
      "    actual: SyntaxError: bad",
    ].join("\n");
    expect(
      matchesProductionError(
        nodeSpecDoesNotThrow,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionStatus(
        [
          "✖ cart (1.5ms)",
          "  AssertionError [ERR_ASSERTION]: Got unwanted exception: expected 413 to be 200",
          '  Actual message: "bad"',
          "    actual: SyntaxError: bad",
        ].join("\n"),
        413,
      ),
    ).toBe(false);

    // Genuine Node TAP failures put `name: 'TypeError'` after `error:`.
    const nodeTapReal = [
      "TAP version 13",
      "# Subtest: cart",
      "not ok 1 - cart",
      "  ---",
      "  duration_ms: 0.96",
      "  failureType: 'testCodeFailure'",
      "  error: \"Cannot read properties of null (reading 'name')\"",
      "  code: 'ERR_TEST_FAILURE'",
      "  name: 'TypeError'",
      "  stack: |-",
      "    TestContext.<anonymous> (cart.test.cjs:1:69)",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        nodeTapReal,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(true);
    expect(
      matchesProductionError(
        nodeTapReal.replace("name: 'TypeError'", "name: 'RangeError'"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    // Node TAP assert.doesNotThrow that actually threw the production TypeError matches via `actual:`.
    const nodeTapActualReal = [
      "not ok 1 - cart",
      "  ---",
      "  error: |-",
      "    Got unwanted exception: cart should not crash",
      "    Actual message: \"Cannot read properties of null (reading 'name')\"",
      "  code: 'ERR_ASSERTION'",
      "  name: 'AssertionError'",
      "  actual:",
      "  error: \"Cannot read properties of null (reading 'name')\"",
      "  name: 'TypeError'",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        nodeTapActualReal,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(true);

    // Node TAP single-line Missing expected exception/rejection assertion descriptions are stripped.
    expect(
      matchesProductionError(
        [
          "not ok 1 - cart",
          "  ---",
          "  error: \"Missing expected exception: prevents TypeError: Cannot read properties of null (reading 'name')\"",
          "  code: 'ERR_ASSERTION'",
          "  name: 'AssertionError'",
          "  ...",
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        [
          "not ok 1 - cart",
          "  ---",
          "  error: \"Missing expected rejection: prevents TypeError: Cannot read properties of null (reading 'name')\"",
          "  code: 'ERR_ASSERTION'",
          "  name: 'AssertionError'",
          "  ...",
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionStatus(
        "  error: \"Missing expected exception: expected 413 to be 200\"\n  name: 'AssertionError'",
        413,
      ),
    ).toBe(false);

    // An authoritative TAP `name:` rejects a mismatched error even when `error:` echoes the type,
    // including across long multiline messages with embedded Error: lines.
    expect(
      matchesProductionError(
        [
          "not ok 1 - cart",
          "  ---",
          "  error: \"TypeError: Cannot read properties of null (reading 'name')\"",
          "  code: 'ERR_TEST_FAILURE'",
          "  name: 'RangeError'",
          "  ...",
        ].join("\n"),
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    const longTapRangeError = [
      "not ok 1 - cart",
      "  ---",
      "  error: |-",
      "    TypeError: Cannot read properties of null (reading 'name')",
      "    detail 1",
      "    Error: nested detail",
      "    detail 3",
      "    detail 4",
      "    detail 5",
      "    detail 6",
      "    detail 7",
      "  code: 'ERR_TEST_FAILURE'",
      "  name: 'RangeError'",
      "  stack: |-",
      "    cart.test.cjs:1:1",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        longTapRangeError,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        longTapRangeError,
        "RangeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(true);
    expect(
      matchesProductionError(
        "  Error: TypeError: Cannot read properties of null (reading 'name')",
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);

    // Indented `name:`, `---`, `...`, and `actual:` lines inside a TAP `error: |-` scalar must not
    // override the real sibling `name:` key at the indentation of `error:`.
    const embeddedTapRangeError = [
      "not ok 1 - cart",
      "  ---",
      "  error: |-",
      "    TypeError: Cannot read properties of null (reading 'name')",
      "    ---",
      "    ...",
      "    actual:",
      "    name: 'TypeError'",
      "  code: 'ERR_TEST_FAILURE'",
      "  name: 'RangeError'",
      "  stack: |-",
      "    cart.test.cjs:1:1",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        embeddedTapRangeError,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        embeddedTapRangeError,
        "RangeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(true);

    const doublyIndentedTapTypeError = [
      "not ok 2 - cart",
      "  ---",
      "  error: |-",
      "    outer line",
      "      Cannot read properties of null (reading 'name')",
      "    ...",
      "    name: 'RangeError'",
      "  code: 'ERR_TEST_FAILURE'",
      "  name: 'TypeError'",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        doublyIndentedTapTypeError,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(true);
    expect(
      matchesProductionError(
        doublyIndentedTapTypeError,
        "RangeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);

    // Embedded `name:`, `---`, `...`, and `actual:` BEFORE a doubly-indented message inside
    // `error: |-` also keep the outer TAP block's authoritative sibling `name:`.
    const leadingEmbeddedTapRangeError = [
      "not ok 1 - cart",
      "  ---",
      "  error: |-",
      "    name: 'TypeError'",
      "    ---",
      "    ...",
      "    actual:",
      "      TypeError: Cannot read properties of null (reading 'name')",
      "  code: 'ERR_TEST_FAILURE'",
      "  name: 'RangeError'",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        leadingEmbeddedTapRangeError,
        "TypeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(false);
    expect(
      matchesProductionError(
        leadingEmbeddedTapRangeError,
        "RangeError",
        "Cannot read properties of null (reading 'name')",
      ),
    ).toBe(true);

    // Embedded `name:` between lines of a multiline error message inside `error: |-` must not split
    // multiline matching of the identical production error.
    const multilineEmbeddedTapName = [
      "not ok 1 - checkout",
      "  ---",
      "  error: |-",
      "    Checkout cannot continue",
      "    name: 'TypeError'",
      "      Invalid order quantity",
      "  code: 'ERR_TEST_FAILURE'",
      "  name: 'RangeError'",
      "  ...",
    ].join("\n");
    expect(
      matchesProductionError(
        multilineEmbeddedTapName,
        "RangeError",
        "Checkout cannot continue\nname: 'TypeError'\n  Invalid order quantity",
      ),
    ).toBe(true);
    expect(
      matchesProductionError(
        multilineEmbeddedTapName,
        "TypeError",
        "Checkout cannot continue\nname: 'TypeError'\n  Invalid order quantity",
      ),
    ).toBe(false);
  });

  test("multi-line Prisma errors match on their message lines, not the code excerpt or across failures", () => {
    const prod = `
Invalid \`prisma.order.create()\` invocation in
/app/dist/webhooks.js:31:24

  28 const order = await tx.order.create(
→ 31   data: {

Unique constraint failed on the fields: (\`providerEventId\`)`;
    const out = `PrismaClientKnownRequestError:
Invalid \`prisma.order.create()\` invocation in
/tmp/repo/src/webhooks.ts:44:19


Unique constraint failed on the fields: (\`providerEventId\`)`;
    expect(matchesProductionError(out, "PrismaClientKnownRequestError", prod)).toBe(true);
    expect(
      matchesProductionError(
        out.replace("Unique constraint", "Foreign key constraint"),
        "PrismaClientKnownRequestError",
        prod,
      ),
    ).toBe(false);

    // Two separate failures must never be stitched into a single multi-line match.
    const twoFailures = [
      "FAIL first",
      "PrismaClientKnownRequestError:",
      "Invalid `prisma.order.create()` invocation in",
      "/tmp/repo/src/webhooks.ts:44:19",
      "Foreign key constraint failed on the fields: (`orderId`)",
      "FAIL second",
      "PrismaClientKnownRequestError:",
      "Unique constraint failed on the fields: (`providerEventId`)",
    ].join("\n");
    expect(matchesProductionError(twoFailures, "PrismaClientKnownRequestError", prod)).toBe(false);

    // Even without FAIL headers, a new Error or Exception header breaks the multi-line search.
    for (const header of ["PrismaClientKnownRequestError:", "Error:", "Exception:"]) {
      const adjacentErrors = [
        "PrismaClientKnownRequestError:",
        "Invalid `prisma.order.create()` invocation in",
        "Foreign key constraint failed on the fields: (`orderId`)",
        header,
        "Unique constraint failed on the fields: (`providerEventId`)",
      ].join("\n");
      expect(matchesProductionError(adjacentErrors, "PrismaClientKnownRequestError", prod)).toBe(
        false,
      );
    }
  });
});

describe("reproduction: verdicts", () => {
  const before = (...codes: [number, string][]) =>
    judgeRun(result(...codes.map(([c, o]) => step(c, o))), "TypeError", TYPE_ERROR);
  const pass3 = judgeRun(result(step(0), step(0), step(0)), "TypeError", TYPE_ERROR);

  test("fails every time with the production error, then passes every time: reproduced", () => {
    const b = before([1, OUT_TYPE_ERROR], [1, OUT_TYPE_ERROR], [1, OUT_TYPE_ERROR]);
    expect(b.runs.every((r) => r.matched)).toBe(true);
    expect(classify(b, pass3).status).toBe("reproduced");
  });

  test("one lucky failure out of three is flaky, never a reproduction", () => {
    const b = before([0, ""], [1, OUT_TYPE_ERROR], [0, ""]);
    expect(classify(b, pass3)).toEqual({
      status: "flaky",
      detail: "the test failed with the production error in 1 of 3 runs",
    });
  });

  test("failing for another reason, passing without the fix, or a patch that doesn't fix it", () => {
    expect(classify(before([1, "SyntaxError: x"], [1, "x"], [1, "x"]), pass3).status).toBe(
      "different_failure",
    );
    expect(classify(pass3, null).status).toBe("not_reproduced");
    const b = before([1, OUT_TYPE_ERROR], [1, OUT_TYPE_ERROR], [1, OUT_TYPE_ERROR]);
    const after = judgeRun(
      result(step(0), step(1, OUT_TYPE_ERROR), step(0)),
      "TypeError",
      TYPE_ERROR,
    );
    expect(classify(b, after)).toEqual({
      status: "fix_failed",
      detail: "the patch made the test pass in 2 of 3 runs",
    });
  });

  test("one run each: fails with the production error, then passes with the patch", () => {
    const b = before([1, OUT_TYPE_ERROR]);
    const pass = judgeRun(result(step(0)), "TypeError", TYPE_ERROR);
    expect(classify(b, pass)).toEqual({ status: "reproduced", detail: "" });
    expect(classify(b, judgeRun(result(step(1, OUT_TYPE_ERROR)), "TypeError", TYPE_ERROR))).toEqual(
      { status: "fix_failed", detail: "the test still failed with the patch" },
    );
    expect(classify(before([1, "SyntaxError: x"]), pass).status).toBe("different_failure");
    expect(classify(before([0, ""]), null).status).toBe("not_reproduced");
  });

  test("the control on the PR base has to fail with the production error too", () => {
    const b = before([1, OUT_TYPE_ERROR]);
    const pass = judgeRun(result(step(0)), "TypeError", TYPE_ERROR);
    expect(classify(b, pass, before([1, OUT_TYPE_ERROR]))).toEqual({
      status: "reproduced",
      detail: "",
    });
    expect(classify(b, null, pass)).toEqual({
      status: "not_reproduced",
      detail: "the test already passed on the base branch without the patch",
    });
    expect(classify(b, null, before([1, "SyntaxError: Unexpected token"]))).toEqual({
      status: "different_failure",
      detail: "the test failed with a different error on the base branch",
    });
    expect(classify(b, null, { status: "error", runs: [], output: "", error: "OOM" })).toEqual({
      status: "error",
      detail: "the base branch check didn't finish: OOM",
    });
    expect(classify(b, null, before([1, OUT_TYPE_ERROR], [0, ""], [0, ""]))).toEqual({
      status: "flaky",
      detail: "the test failed with the production error in 1 of 3 runs on the base branch",
    });
  });

  test("an install failure is an error, not a reproduction", () => {
    const r = judgeRun(
      {
        status: "failed",
        durationMs: 1,
        steps: [{ name: "install", command: "npm ci", exitCode: 1, output: "E404", ms: 1 }],
      },
      "TypeError",
      TYPE_ERROR,
    );
    expect(r.status).toBe("error");
    expect(classify(r, null).status).toBe("error");
  });

  test("production's revision is the newest release that is a commit", () => {
    expect(
      productionRevision([{ release: "v1.2" }, { release: "ABCDEF1234567" }, { release: null }]),
    ).toBe("abcdef1234567");
    expect(productionRevision([{ release: "dpl_123" }])).toBeNull();
  });
});

function fakeSession() {
  const log: string[] = [];
  const session: SandboxSession = {
    writeFile: async (path) => {
      log.push(`write ${path}`);
    },
    disableNetwork: async () => {
      log.push("offline");
    },
    exec: async (command) => {
      log.push(`exec ${command}`);
      return { exitCode: command.startsWith("fail") ? 1 : 0, output: command };
    },
  };
  return { log, session };
}

describe("sandbox steps", () => {
  const input = (overrides: Partial<SandboxRunInput> = {}): SandboxRunInput => ({
    tarball: new ArrayBuffer(1),
    commands: { install: "npm ci", build: "tsc", test: "vitest run {files}" },
    changedFiles: ["src/a.test.ts"],
    overlay: [{ path: "src/a.test.ts", content: "test" }],
    testRuns: 3,
    ...overrides,
  });

  test("overlay first, network off after install, the test repeated", async () => {
    const { log, session } = fakeSession();
    const r = await runSteps(session, input(), Date.now() + 60_000);
    expect(r.status).toBe("passed");
    expect(log).toEqual([
      "write src/a.test.ts",
      "exec npm ci",
      "offline",
      "exec tsc",
      "exec vitest run 'src/a.test.ts'",
      "exec vitest run 'src/a.test.ts'",
      "exec vitest run 'src/a.test.ts'",
    ]);
  });

  test("every test run happens even after a failure; a failed build stops the run", async () => {
    const { log, session } = fakeSession();
    const r = await runSteps(
      session,
      input({ commands: { install: null, build: null, test: "fail {files}" } }),
      Date.now() + 60_000,
    );
    expect(r.status).toBe("failed");
    expect(r.steps).toHaveLength(3);
    expect(log[1]).toBe("offline");
    const stopped = fakeSession();
    const s = await runSteps(
      stopped.session,
      input({ commands: { install: null, build: "fail build", test: "vitest" } }),
      Date.now() + 60_000,
    );
    expect(s.steps.map((x) => x.name)).toEqual(["build"]);
  });

  test("overlay paths can't leave the repo", async () => {
    const { session } = fakeSession();
    for (const path of ["../x.ts", "/etc/passwd", "a//b.ts"])
      await expect(
        runSteps(session, input({ overlay: [{ path, content: "" }] }), Date.now() + 1000),
      ).rejects.toThrow("refusing to write");
  });
});

describe("E2B runner (fake sandbox, never the paid service)", () => {
  test("uploads the repo and overlay, cuts the network after install, always kills the VM", async () => {
    const calls: string[] = [];
    const fake: E2BSandbox = {
      files: {
        write: async (path) => {
          calls.push(`write ${path}`);
        },
      },
      commands: {
        run: async (cmd) => {
          calls.push(`run ${cmd.split(" ")[0]}`);
          return {
            exitCode: cmd.startsWith("vitest") ? 1 : 0,
            stdout: "TypeError: boom",
            stderr: "",
          };
        },
      },
      updateNetwork: async (opts) => {
        calls.push(`network ${opts.denyOut.join(",")}`);
      },
      kill: async () => {
        calls.push("kill");
      },
    };
    const runner = new E2BRunner("key", async (key) => {
      expect(key).toBe("key");
      return fake;
    });
    const r = await runner.run({
      tarball: new ArrayBuffer(4),
      commands: { install: "npm ci", build: null, test: "vitest run {files}" },
      changedFiles: ["t.test.ts"],
      overlay: [{ path: "t.test.ts", content: "x" }],
      testRuns: 2,
    });
    expect(r.status).toBe("failed");
    expect(r.steps.map((s) => s.exitCode)).toEqual([0, 1, 1]);
    expect(calls).toEqual([
      "write /tmp/repo.tgz",
      "run mkdir",
      "write /home/user/repo/t.test.ts",
      "run npm",
      "network 0.0.0.0/0",
      "run vitest",
      "run vitest",
      "kill",
    ]);
  });

  test("a sandbox that can't start is an error result, not a throw", async () => {
    const runner = new E2BRunner("key", async () => {
      throw new Error("quota exceeded");
    });
    const r = await runner.run({
      tarball: new ArrayBuffer(1),
      commands: { install: null, build: null, test: "x" },
      changedFiles: [],
    });
    expect(r).toMatchObject({ status: "error", error: "quota exceeded" });
  });
});

describe("runReproduction", () => {
  const events = (release: string | null) => [
    { release, message: TYPE_ERROR, errorType: "TypeError" },
  ];
  const fix = (release: string | null) =>
    ({
      id: "f",
      status: "ready",
      testPath: "src/checkout.regression.test.ts",
      testContent: "test()",
      edits: [{ path: "src/checkout.ts", search: "a.line1", replace: "a?.line1" }],
      incident: {
        message: TYPE_ERROR,
        errorType: "TypeError",
        events: events(release),
        project: {
          repoOwner: "o",
          repoName: "r",
          defaultBranch: "main",
          checkInstall: "npm ci",
          checkTest: "vitest run {files}",
        },
      },
    }) as never;
  const gh = (refs: string[]) =>
    ({
      getBranchSha: async () => "head000",
      downloadTarball: async (_o: string, _r: string, ref: string) => {
        refs.push(ref);
        if (ref === "deadbeef00") throw Object.assign(new Error("Not Found"), { status: 404 });
        return new ArrayBuffer(8);
      },
      getFile: async () => "const x = a.line1;",
    }) as never;

  test("fails on production's release, passes with the patch on the PR base", async () => {
    const inputs: SandboxRunInput[] = [];
    const runner = {
      name: "Fake",
      run: async (input: SandboxRunInput) => {
        inputs.push(input);
        const patched = input.overlay?.some((f) => f.path === "src/checkout.ts");
        return result(
          ...Array.from({ length: input.testRuns ?? 1 }, () =>
            patched ? step(0) : step(1, OUT_TYPE_ERROR),
          ),
        );
      },
    };
    const refs: string[] = [];
    const r: Reproduction = await runReproduction(fix("abc1234def"), gh(refs), runner);
    expect(r.status).toBe("reproduced");
    expect(r).toMatchObject({
      revision: "abc1234def",
      revisionSource: "release",
      baseRevision: "head000",
      runner: "Fake",
    });
    expect(refs).toEqual(["abc1234def", "head000"]);
    expect(inputs[0]!.overlay).toEqual([
      { path: "src/checkout.regression.test.ts", content: "test()" },
    ]);
    expect(inputs[0]!.commands.build).toBeNull();
    // The control: the PR's base without the patch still fails.
    expect(inputs[1]!.overlay).toEqual([
      { path: "src/checkout.regression.test.ts", content: "test()" },
    ]);
    expect(r.control?.status).toBe("failed");
    expect(inputs[2]!.overlay).toEqual([
      { path: "src/checkout.ts", content: "const x = a?.line1;" },
      { path: "src/checkout.regression.test.ts", content: "test()" },
    ]);
    expect(inputs.map((i) => i.testRuns)).toEqual([1, 1, 1]);
    expect(r.summary).toBe(
      "Reproduced: the regression test failed with the production error on abc1234 and head000, and passed with the patch",
    );
    expect(isVerifiedFix(r)).toBe(true);
  });

  test("a bug the default branch already fixed doesn't credit the patch", async () => {
    const inputs: SandboxRunInput[] = [];
    const runner = {
      name: "Fake",
      run: async (input: SandboxRunInput) => {
        inputs.push(input);
        const prod = inputs.length === 1;
        return result(
          ...Array.from({ length: input.testRuns ?? 1 }, () =>
            prod ? step(1, OUT_TYPE_ERROR) : step(0),
          ),
        );
      },
    };
    const r = await runReproduction(fix("abc1234def"), gh([]), runner);
    expect(inputs).toHaveLength(2);
    expect(r.status).toBe("not_reproduced");
    expect(r.after).toBeNull();
    expect(r.baseRevision).toBe("head000");
    expect(r.summary).toContain("already passes on head000 without the patch");
  });

  test("a different error on the PR base: no patched run, not verified", async () => {
    const inputs: SandboxRunInput[] = [];
    const runner = {
      name: "Fake",
      run: async (input: SandboxRunInput) => {
        inputs.push(input);
        return result(
          step(1, inputs.length === 1 ? OUT_TYPE_ERROR : "SyntaxError: Unexpected token"),
        );
      },
    };
    const r = await runReproduction(fix("abc1234def"), gh([]), runner);
    expect(inputs).toHaveLength(2);
    expect(r).toMatchObject({ status: "different_failure", after: null, baseRevision: "head000" });
    expect(r.control?.runs).toEqual([{ exitCode: 1, matched: false }]);
    expect(isVerifiedFix(r)).toBe(false);
    expect(r.summary).toBe(
      "Original failure not reproduced on head000: the test failed on abc1234 with the production error, but failed with a different error on head000",
    );
  });

  test("a control run that doesn't finish is an error, never the patched run", async () => {
    const inputs: SandboxRunInput[] = [];
    const runner = {
      name: "Fake",
      run: async (input: SandboxRunInput): Promise<SandboxResult> => {
        inputs.push(input);
        return inputs.length === 1
          ? result(step(1, OUT_TYPE_ERROR))
          : { status: "error", steps: [], error: "sandbox timed out", durationMs: 1 };
      },
    };
    const r = await runReproduction(fix("abc1234def"), gh([]), runner);
    expect(inputs).toHaveLength(2);
    expect(r).toMatchObject({ status: "error", after: null, baseRevision: "head000" });
    expect(r.control?.status).toBe("error");
    expect(isVerifiedFix(r)).toBe(false);
    expect(r.summary).toBe("Reproduction didn't finish on head000: sandbox timed out");
  });
  test("no release SHA (or an unknown one): the default branch, and it says so", async () => {
    const runner = { name: "Fake", run: async () => result(step(0), step(0), step(0)) };
    const refs: string[] = [];
    const r = await runReproduction(fix("deadbeef00"), gh(refs), runner);
    expect(refs).toEqual(["deadbeef00", "head000"]);
    expect(r).toMatchObject({
      status: "not_reproduced",
      revision: "head000",
      revisionSource: "default_branch",
      after: null,
    });
    const verification = verificationSection({
      reproduction: r,
      testPath: "src/checkout.regression.test.ts",
      ciStatus: "passed",
      ciSummary: "CI passed (2 checks)",
    });
    expect(verification).toContain("Incident fix unverified");
    expect(verification).toContain("carry no release SHA");
    expect(verification).toContain("✅ CI passed (2 checks)");
  });

  test("an abbreviated production SHA matching the base skips the redundant control run", async () => {
    const head = "a".repeat(40);
    let calls = 0;
    const runner = {
      name: "Fake",
      run: async (input: SandboxRunInput) => {
        calls++;
        const patched = input.overlay?.some((f) => f.path === "src/checkout.ts");
        return result(patched ? step(0) : step(1, OUT_TYPE_ERROR));
      },
    };
    const r = await runReproduction(
      fix(head.slice(0, 7)),
      {
        getBranchSha: async () => head,
        downloadTarball: async () => new ArrayBuffer(8),
        getFile: async () => "const x = a.line1;",
      } as never,
      runner,
    );
    expect(calls).toBe(2);
    expect(r.status).toBe("reproduced");
    expect(r.control).toBeNull();
    expect(r.summary).toBe(
      "Reproduced: the regression test failed on aaaaaaa with the production error, and passed with the patch",
    );
  });

  test("when the control matches on the PR base but the patch still fails, verdict is fix_failed", async () => {
    const inputs: SandboxRunInput[] = [];
    const runner = {
      name: "Fake",
      run: async (input: SandboxRunInput) => {
        inputs.push(input);
        return result(step(1, OUT_TYPE_ERROR));
      },
    };
    const r = await runReproduction(fix("abc1234def"), gh([]), runner);
    expect(inputs).toHaveLength(3);
    expect(r).toMatchObject({
      status: "fix_failed",
      revision: "abc1234def",
      baseRevision: "head000",
    });
    expect(r.control?.runs).toEqual([{ exitCode: 1, matched: true }]);
    expect(r.after?.status).toBe("failed");
    expect(isVerifiedFix(r)).toBe(false);
  });

  test("a patch that no longer applies cleanly on the PR base stops with an error", async () => {
    let calls = 0;
    const runner = {
      name: "Fake",
      run: async () => {
        calls++;
        return result(step(1, OUT_TYPE_ERROR));
      },
    };
    const r = await runReproduction(
      fix("abc1234def"),
      {
        getBranchSha: async () => "head000",
        downloadTarball: async () => new ArrayBuffer(8),
        getFile: async () => "const x = completelyDifferentCode();",
      } as never,
      runner,
    );
    // Only the before run executed; control and patched runs are skipped when applyEdits fails.
    expect(calls).toBe(1);
    expect(r).toMatchObject({
      status: "error",
      baseRevision: "head000",
      control: null,
      after: { status: "error", runs: [] },
    });
    expect(r.after?.error).toContain("the patch no longer applies");
    expect(r.summary).toContain("Reproduction didn't finish");
    expect(isVerifiedFix(r)).toBe(false);
  });
});

describe("verification section in the PR body", () => {
  const run = (status: "passed" | "failed", runs: [number, boolean][], output = "") => ({
    status,
    runs: runs.map(([exitCode, matched]) => ({ exitCode, matched })),
    output,
  });
  const base: Reproduction = {
    status: "reproduced",
    summary: "Reproduced",
    revision: "abc1234def",
    revisionSource: "release",
    baseRevision: "head0001234",
    testPath: "src/checkout.regression.test.ts",
    runner: "Fake",
    before: run("failed", [[1, true]], "TypeError: before"),
    after: run("passed", [[0, false]], "1 passed"),
    control: null,
    at: "2026-12-01T00:00:00.000Z",
  };
  const section = (reproduction: Reproduction) =>
    verificationSection({
      reproduction,
      testPath: reproduction.testPath,
      ciStatus: "passed",
      ciSummary: "CI passed (2 checks)",
    });

  test("one run per revision reads as a plain result, with the PR base row", () => {
    const text = section({ ...base, control: run("failed", [[1, true]], "TypeError: on base") });
    expect(text).toContain(
      "| Regression test on `abc1234`, before the fix | ❌ Failed with the production error |",
    );
    expect(text).toContain(
      "| Same test on `head000` (PR base), without the fix | ❌ Failed with the production error |",
    );
    expect(text).toContain("| Same test on `head000`, with the fix | ✅ Passed |");
    expect(text).toContain("<summary>On PR base, without the fix: test output</summary>");
    expect(text).toContain("TypeError: on base");
    expect(text).not.toContain("1/1");
    expect(text).not.toContain("Incident fix unverified");
  });

  test("single runs that miss: passed before, another error, still failing after", () => {
    const passed = section({
      ...base,
      status: "not_reproduced",
      summary: "Original failure not reproduced: the test passed without the fix on abc1234",
      before: run("passed", [[0, false]]),
      after: null,
    });
    expect(passed).toContain("⚠️ Passed without the fix");
    expect(passed).toContain("| Same test on `head000`, with the fix | Not run |");
    expect(
      section({ ...base, status: "different_failure", before: run("failed", [[1, false]]) }),
    ).toContain("❌ Failed, but not with the production error");
    expect(
      section({ ...base, status: "fix_failed", after: run("failed", [[1, false]]) }),
    ).toContain("| Same test on `head000`, with the fix | ❌ Failed |");
  });

  test("rows stored with three runs keep their counts", () => {
    const text = section({
      ...base,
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
    });
    expect(text).toContain("❌ Failed 3/3 runs, 3/3 with the production error");
    expect(text).toContain("| Same test with the fix | ✅ Passed 3/3 runs |");
    expect(text).not.toContain("PR base");
  });

  test("a patched run repeated on the PR head names that commit", () => {
    expect(section({ ...base, afterRevision: "fedcba9876" })).toContain(
      "| Same test on `fedcba9`, with the fix | ✅ Passed |",
    );
    expect(section({ ...base, baseRevision: "abc1234def" })).toContain(
      "| Same test with the fix | ✅ Passed |",
    );
  });

  test("historical rows with a mismatched control are normalized in PR body, API DTO, and notifications", () => {
    const badControl = {
      ...base,
      control: run("failed", [[1, false]], "RangeError: Invalid time value"),
    };
    expect(isVerifiedFix(badControl)).toBe(false);
    expect(section(badControl)).toContain("Incident fix unverified");

    const dto = toFixDTO({
      id: "fix1",
      analysisId: "a1",
      status: "pr_open",
      explanation: null,
      edits: [],
      diff: "",
      branch: "hotfix/hf-1",
      prNumber: 7,
      prUrl: "https://github.com/acme/web/pull/7",
      error: null,
      outcome: null,
      outcomeAt: null,
      ciStatus: "passed",
      ciSummary: "CI passed (1 check)",
      ciChecks: [],
      ciAttempts: 0,
      testPath: badControl.testPath,
      testContent: "test()",
      reproduction: badControl,
      mergeSha: null,
      deployedRelease: null,
      deployedAt: null,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-01T00:00:00Z"),
    } as never);
    expect(dto.reproduction?.status).toBe("different_failure");
    expect(dto.reproduction?.summary).toContain("Original failure not reproduced on head000");

    const msg = buildMessage({
      kind: "pr_opened",
      incident: {
        id: "inc1",
        seq: 1,
        title: "Checkout crash",
        message: TYPE_ERROR,
        environment: "production",
        occurrences: 2,
        severity: "high",
      } as never,
      project: { name: "web", requireCi: true } as never,
      analysis: { status: "completed", title: "Checkout crash", summary: "Null read" } as never,
      fix: {
        id: "fix1",
        status: "pr_open",
        explanation: null,
        diff: "+x",
        prNumber: 7,
        prUrl: "https://github.com/acme/web/pull/7",
        ciStatus: "passed",
        ciSummary: "CI passed (1 check)",
        reproduction: badControl,
      } as never,
    });
    expect(msg.heading).toBe("PR open, fix not verified");
    expect(msg.buttons.some((b) => b.callback === "m:fix1")).toBe(false);
    const reproSection = msg.sections.find((s) => s.label.includes("Reproduction"));
    expect(reproSection?.label).toContain("Incident fix unverified");
    expect(reproSection?.text).toContain("Original failure not reproduced on head000");

    // Held handoff for a historical mismatched control never claims the fix is verified.
    const held = buildMessage({
      kind: "handoff",
      reason: "held",
      incident: {
        id: "inc1",
        seq: 1,
        title: "Checkout crash",
        message: TYPE_ERROR,
        environment: "production",
        occurrences: 2,
        severity: "high",
      } as never,
      project: { name: "web", requireCi: true } as never,
      analysis: {
        status: "completed",
        title: "Checkout crash",
        summary: "Null read",
        manualSteps: [],
      } as never,
      fix: {
        id: "fix1",
        status: "ready",
        explanation: null,
        diff: "+x",
        prNumber: null,
        prUrl: null,
        ciStatus: null,
        ciSummary: null,
        reproduction: badControl,
      } as never,
    });
    const why = held.sections.find((s) => s.label === "Why it stopped")?.text ?? "";
    expect(why).not.toContain("The fix is verified");
    expect(why).toContain("Original failure not reproduced on head000");

    // External PR head move past afterRevision invalidates PR body and notifications.
    const movedRepro = { ...base, afterRevision: "bbb2222" };
    expect(
      verificationSection({
        reproduction: movedRepro,
        headSha: "ddd4444",
        testPath: movedRepro.testPath,
        ciStatus: "passed",
        ciSummary: "CI passed (1 check)",
      }),
    ).toContain("Incident fix unverified");
  });
});

test("a taken test path gets another name that still runs as a test", () => {
  const names = [
    "src/checkout.regression.test.ts",
    "tests/test_cart.py",
    "pkg/cart/cart_test.go",
    "spec/cart_spec.rb",
    "tests/cart.js",
  ].map((p) => alternateTestPath(p, "HF-00P"));
  expect(names).toEqual([
    "src/checkout.regression_hotfix_hf_00p.test.ts",
    "tests/test_cart_hotfix_hf_00p.py",
    "pkg/cart/cart_hotfix_hf_00p_test.go",
    "spec/cart_hotfix_hf_00p_spec.rb",
    "tests/cart_hotfix_hf_00p.js",
  ]);
  expect(names.every((p) => TEST_FILE.test(p))).toBe(true);
  expect(alternateTestPath("src/a.test.ts", "HF-1", 2)).toBe("src/a_hotfix_hf_1_2.test.ts");
});

describe("regression test policy", () => {
  const ctx = { allPaths: ["src/checkout.ts", "src/checkout.test.ts", "package.json"] };
  test("a new, parseable test file next to the others", () => {
    expect(
      validateRegressionTest(
        {
          path: "./src/checkout.legacy.test.ts",
          content: "import { test } from 'vitest';\ntest('x', () => {});",
        },
        ctx,
      ),
    ).toEqual({
      ok: true,
      test: {
        path: "src/checkout.legacy.test.ts",
        content: "import { test } from 'vitest';\ntest('x', () => {});",
      },
    });
  });

  test("rejects existing files, non-test names, protected paths, broken code and missing tests", () => {
    const errors = (path: string, content = "test('x', () => {})") => {
      const r = validateRegressionTest({ path, content }, ctx);
      return r.ok ? [] : r.errors;
    };
    expect(errors("src/checkout.test.ts")[0]).toContain("already exists");
    expect(errors("src/checkout.ts")[0]).toContain("doesn't look like a test file");
    expect(errors("vitest.config.ts")[0]).toContain("can't be written");
    expect(errors("../x.test.ts")[0]).toContain("outside the repository");
    expect(errors("src/new.test.ts", "test('x', () => {")[0]).toContain("doesn't parse");
    expect(validateRegressionTest(null, ctx).ok).toBe(false);
  });

  test("relative imports of the example test resolve to repo files", () => {
    expect(
      relativeImports(
        "test/checkout.test.ts",
        'import { createApp } from "../src/app";\nimport { customer } from "./helpers";\nimport x from "vitest";',
        ["src/app.ts", "test/helpers.ts", "test/checkout.test.ts"],
      ),
    ).toEqual(["src/app.ts", "test/helpers.ts"]);
  });

  test("test files by convention, and the closest one as an example", () => {
    for (const p of ["a/b.test.ts", "tests/x.ts", "pkg/x_test.go", "test_x.py", "__tests__/a.js"])
      expect(TEST_FILE.test(p)).toBe(true);
    expect(TEST_FILE.test("src/test-utils.ts")).toBe(false);
    expect(
      closestTest("src/billing/renew.ts", [
        "src/orders/checkout.test.ts",
        "src/billing/invoice.test.ts",
        "src/billing/renew.test.ts",
      ]),
    ).toBe("src/billing/renew.test.ts");
  });
});

describe("handoff", () => {
  const incident = {
    id: "inc1",
    seq: 9,
    workspaceId: "ws",
    title: "TypeError",
    errorType: "TypeError",
    message: TYPE_ERROR,
    environment: "production",
    occurrences: 4,
    severity: "high",
    culprit: "shippingLabel (src/checkout.ts:41)",
  } as never;
  const analysis = {
    status: "completed",
    title: "Legacy orders have no address",
    summary: "Checkout crashes for orders created before the address migration.",
    rootCause: "src/checkout.ts:41 reads address.line1 without a null check.",
    category: "data",
    manualSteps: ["Backfill addresses for legacy orders"],
    evidence: [{ verified: true }, { verified: false }],
    trace: [
      { kind: "file", label: "Read src/checkout.ts" },
      { kind: "commit", label: "Read deploy abc1234" },
    ],
    confidence: 0.8,
  } as never;
  const reproduction = {
    status: "different_failure",
    summary:
      "Original failure not reproduced: the test failed, but not with the production error on abc1234",
  };

  test("what broke, what Hotfix checked, why it stopped, what to check next, links", () => {
    const m = buildMessage({
      kind: "handoff",
      reason: "not_reproduced",
      incident,
      project: { name: "shop", requireCi: true } as never,
      analysis,
      fix: {
        id: "f1",
        status: "ready",
        diff: "",
        explanation: "Guard the address",
        testPath: "src/checkout.legacy.test.ts",
        reproduction,
        prNumber: null,
        prUrl: null,
      } as never,
    });
    expect(m.heading).toBe("Needs you: fix not verified");
    const labels = m.sections.map((s) => s.label);
    for (const l of ["What broke", "What Hotfix checked", "Why it stopped", "Check next"])
      expect(labels).toContain(l);
    expect(labels).toContain("Proposed patch (Incident fix unverified)");
    const text = Object.fromEntries(m.sections.map((s) => [s.label, s.text]));
    expect(text["What Hotfix checked"]).toContain("Read src/checkout.ts");
    expect(text["What Hotfix checked"]).toContain("1/2 evidence quotes matched");
    expect(text["Why it stopped"]).toContain("Hotfix doesn't open a PR for an unverified fix");
    expect(text["Check next"]).toContain("src/checkout.legacy.test.ts");
    expect(m.buttons.map((b) => b.label)).toEqual(["🚀 Open PR (unverified)", "📋 Details"]);
  });

  test("a test that passes, or fails differently, on the default branch says so", () => {
    const message = (control: Reproduction["control"], status: Reproduction["status"]) =>
      buildMessage({
        kind: "handoff",
        reason: "not_reproduced",
        incident,
        project: { name: "shop", requireCi: true } as never,
        analysis,
        fix: {
          id: "f1",
          status: "ready",
          diff: "",
          explanation: "Guard the address",
          testPath: "src/checkout.legacy.test.ts",
          reproduction: {
            status,
            summary: "Not proven",
            revision: "abc1234def",
            revisionSource: "release",
            baseRevision: "head0001234",
            testPath: "src/checkout.legacy.test.ts",
            runner: "Fake",
            before: { status: "failed", runs: [{ exitCode: 1, matched: true }], output: "" },
            after: null,
            control,
            at: "2026-12-01T00:00:00.000Z",
          },
          prNumber: null,
          prUrl: null,
        } as never,
      });
    const next = (m: ReturnType<typeof buildMessage>) =>
      m.sections.find((s) => s.label === "Check next")?.text ?? "";
    const fixed = next(
      message(
        { status: "passed", runs: [{ exitCode: 0, matched: false }], output: "1 passed" },
        "not_reproduced",
      ),
    );
    expect(fixed).toContain("production's revision (abc1234)");
    expect(fixed).toContain("already passes on the default branch (head000) without the patch");
    expect(fixed).toContain("may already be fixed there");
    const different = next(
      message(
        {
          status: "failed",
          runs: [{ exitCode: 1, matched: false }],
          output: "FAIL x\nSyntaxError: Unexpected token '}'",
        },
        "different_failure",
      ),
    );
    expect(different).toContain("production's revision (abc1234)");
    expect(different).toContain("a different error on the default branch (head000)");
    expect(different).toContain("SyntaxError: Unexpected token '}'");
  });

  test("no patch is 'not a code bug' only when the cause is outside the code", () => {
    expect(handoffReasonWithoutPatch({ fix: null, category: "config" })).toBe("not_code");
    expect(handoffReasonWithoutPatch({ fix: null, category: "dependency" })).toBe("not_code");
    expect(handoffReasonWithoutPatch({ fix: null, category: "code_bug" })).toBe("no_patch");
    expect(handoffReasonWithoutPatch({ fix: null, category: "logic" })).toBe("no_patch");
  });

  test("a cause outside the code names the next step and offers no patch", () => {
    const m = buildMessage({
      kind: "handoff",
      reason: "not_code",
      incident,
      project: { name: "shop" } as never,
      analysis,
      fix: null,
    });
    const text = Object.fromEntries(m.sections.map((s) => [s.label, s.text]));
    expect(text["Why it stopped"]).toContain("outside the code (data)");
    expect(text["Check next"]).toBe("Backfill addresses for legacy orders");
    expect(m.buttons.map((b) => b.label)).toEqual(["✔︎ Resolve", "📋 Details"]);
    expect(pagerDutyAction("handoff")).toBe("trigger");
  });
});

describe("a merge isn't recovery", () => {
  const deployedAt = new Date("2026-12-01T10:00:00Z");
  const at = (min: number) => new Date(deployedAt.getTime() + min * 60_000);

  test("only errors from the release with the fix (or later) count", () => {
    expect(
      countsAsRecurrence({ deployedAt: null }, { occurredAt: at(60), release: "b" }, at(0)),
    ).toBe(false);
    expect(countsAsRecurrence({ deployedAt }, { occurredAt: at(-1), release: "b" }, at(0))).toBe(
      false,
    );
    // Old release still rolling out.
    expect(countsAsRecurrence({ deployedAt }, { occurredAt: at(5), release: "a" }, at(-30))).toBe(
      false,
    );
    expect(countsAsRecurrence({ deployedAt }, { occurredAt: at(5), release: "b" }, at(0))).toBe(
      true,
    );
    // A release Hotfix hasn't recorded yet is newer than everything it has.
    expect(countsAsRecurrence({ deployedAt }, { occurredAt: at(5), release: "c" }, null)).toBe(
      true,
    );
    // No release: only after the grace period.
    expect(countsAsRecurrence({ deployedAt }, { occurredAt: at(5), release: null }, null)).toBe(
      false,
    );
    expect(countsAsRecurrence({ deployedAt }, { occurredAt: at(11), release: null }, null)).toBe(
      true,
    );
  });

  test("merged and verified messages say what's confirmed; PagerDuty waits for recovery", () => {
    const base = {
      incident: {
        id: "i",
        seq: 1,
        workspaceId: "w",
        title: "t",
        message: "m",
        occurrences: 1,
        severity: "high",
      } as never,
      project: { name: "p" } as never,
      analysis: null,
    };
    const fix = {
      id: "f",
      status: "merged",
      prNumber: 7,
      mergeSha: "abcdef123",
      mergedAt: new Date(),
      deployedRelease: "fedcba987654",
      diff: "",
    } as never;
    const merged = buildMessage({ ...base, kind: "merged", fix });
    expect(merged.heading).toBe("Fix merged, recovery unconfirmed");
    expect(merged.sections[0]!.text).toContain("release that contains abcdef1");
    const verified = buildMessage({ ...base, kind: "verified", fix });
    expect(verified.heading).toBe("Recovery confirmed");
    expect(pagerDutyAction("merged")).toBeNull();
    expect(pagerDutyAction("verified")).toBe("resolve");
    expect(pagerDutyAction("resolved")).toBe("resolve");
  });
});

describe("CI policy", () => {
  test("merge is blocked with no CI results only when the project requires CI", () => {
    const fix = (ciStatus: string | null) => ({ ciStatus, prNumber: 3 });
    expect(mergeBlockedReason(fix("none"), true)).toContain("requires passing CI before merge");
    expect(mergeBlockedReason(fix(null), true)).toContain("requires passing CI before merge");
    expect(mergeBlockedReason(fix("unknown"), true)).toBeNull(); // re-checks CI first
    expect(mergeBlockedReason(fix("none"), false)).toBeNull();
    expect(mergeBlockedReason(fix("passed"), true)).toBeNull();
    expect(mergeBlockedReason(fix("pending"), false)).toContain("still running");
    expect(mergeBlockedReason(fix("failed"), false)).toContain("CI failed");
  });
});

// Real containers: run with HOTFIX_DOCKER_TESTS=1 (needs Docker and the alpine image).
describe.skipIf(!process.env.HOTFIX_DOCKER_TESTS)("Docker runner", () => {
  async function tarball(files: Record<string, string>) {
    const dir = `${process.env.TMPDIR ?? "/tmp"}/hotfix-docker-test-${crypto.randomUUID()}`;
    for (const [path, content] of Object.entries(files))
      await Bun.write(`${dir}/repo/${path}`, content);
    await Bun.spawn(["tar", "czf", `${dir}/repo.tgz`, "-C", dir, "repo"]).exited;
    const data = await Bun.file(`${dir}/repo.tgz`).arrayBuffer();
    await Bun.spawn(["rm", "-rf", dir]).exited;
    return data;
  }

  test("network on for install only, overlay written, container removed", async () => {
    const runner = new DockerRunner({ image: "alpine:3.20" });
    const r = await runner.run({
      tarball: await tarball({ "app.sh": "echo app" }),
      commands: {
        install: "wget -q -T 5 -O /dev/null http://example.com && echo online",
        build: null,
        test: "cat {files}; whoami; wget -q -T 3 -O /dev/null http://example.com && echo LEAK || echo offline",
      },
      changedFiles: ["t/new.test.sh"],
      overlay: [{ path: "t/new.test.sh", content: "overlay-ok" }],
      testRuns: 2,
    });
    expect(r.status).toBe("passed");
    expect(r.steps[0]!.output).toContain("online");
    for (const s of r.steps.slice(1)) {
      expect(s.output).toContain("overlay-ok");
      expect(s.output).toContain("offline");
      expect(s.output).not.toContain("LEAK");
      expect(s.output).not.toContain("root");
    }
    const left = Bun.spawnSync(["docker", "ps", "-a", "--filter", "name=hotfix-sandbox-", "-q"]);
    expect(left.stdout.toString().trim()).toBe("");
  }, 120_000);
});

test("incident titles skip the blank first line of multi-line errors", () => {
  expect(
    incidentTitle({
      errorType: "PrismaClientKnownRequestError",
      message:
        "\nInvalid `prisma.order.create()` invocation in\n/app/src/webhooks.ts:20:17\n\nUnique constraint failed on the fields: (`providerEventId`)",
    }),
  ).toBe(
    "PrismaClientKnownRequestError: Invalid `prisma.order.create()` invocation in Unique constraint failed on the fields: (`providerEventId`)",
  );
});

test("a spike's prompt carries the errors on its route", async () => {
  const { buildUserPrompt } = await import("../src/modules/analysis/prompt");
  const now = new Date();
  const text = buildUserPrompt({
    incident: {
      title: "5xx on /checkout went from 3% to 80%",
      message: "spike",
      errorType: null,
      occurrences: 1,
      firstSeenAt: now,
      lastSeenAt: now,
      environment: "production",
      route: "/checkout",
      culprit: null,
    } as never,
    project: { repoOwner: "o", repoName: "r", defaultBranch: "main", pathPrefix: "" } as never,
    events: [],
    context: null,
    githubAvailable: false,
    related: [
      {
        kind: "error",
        occurrences: 40,
        firstSeenAt: now,
        title: "PaymentProviderError: timed out",
        message: "Payment provider timed out after 3000ms",
        events: [
          {
            stack: "PaymentProviderError: timed out\n    at charge (src/payments/client.ts:48:15)",
          },
        ],
      },
    ] as never,
  });
  expect(text).toContain("<related_incidents");
  expect(text).toContain("message: Payment provider timed out after 3000ms");
  expect(text).toContain("at charge (src/payments/client.ts:48:15)");
});

describe("reproduction through the HTTP status", () => {
  test("a test that receives the production error status reproduces it", () => {
    expect(
      matchesProductionStatus("AssertionError: expected 413 to be 200 // Object.is", 413),
    ).toBe(true);
    expect(matchesProductionStatus("Expected: 200\nReceived: 502", 502)).toBe(true);
    expect(
      matchesProductionStatus('Error: expected 200 "OK", got 413 "Payload Too Large"', 413),
    ).toBe(true);
    expect(matchesProductionStatus("expected 404 to be 200", 413)).toBe(false);
    expect(matchesProductionStatus("expected 200 to be 413", 413)).toBe(false);
    expect(matchesProductionStatus("expected 404 to be 200", 404)).toBe(true);
    expect(matchesProductionStatus("expected 413 to be 200", null)).toBe(false);
    expect(matchesProductionStatus("expected 200 to be 201", 200)).toBe(false);
  });

  test("judgeRun uses it only when the error text itself isn't in the output", () => {
    const out = "AssertionError: expected 413 to be 200";
    const r = judgeRun(
      result(step(1, out), step(1, out), step(1, out)),
      "PayloadTooLargeError",
      "request entity too large",
      413,
    );
    expect(r.runs.every((x) => x.matched)).toBe(true);
    const wrong = judgeRun(
      result(step(1, out)),
      "PayloadTooLargeError",
      "request entity too large",
      500,
    );
    expect(wrong.runs[0]!.matched).toBe(false);
  });

  test("a bare 500 doesn't stand for a known error, only for a status-only one", () => {
    const out = "AssertionError: expected 500 to be 200";
    // Production threw a TypeError: any other crash also returns 500, so the test must show it.
    expect(judgeRun(result(step(1, out)), "TypeError", TYPE_ERROR, 500).runs[0]!.matched).toBe(
      false,
    );
    // Production only saw "500 on POST /orders": the status is all there is to match.
    expect(judgeRun(result(step(1, out)), null, "500 on POST /orders", 500).runs[0]!.matched).toBe(
      true,
    );
  });
});

test("traffic counts on the declared route for an incident stored with its raw path", () => {
  expect(sameRoute("/products/p_olive/image", "/products/:id/image")).toBe(true);
  expect(sameRoute("/products/:id/image", "/products/:id/image")).toBe(true);
  expect(sameRoute("/products/p_olive/image", "/products/:id/price")).toBe(false);
  expect(sameRoute("/a/b", "/:x/:y")).toBe(false);
  expect(sameRoute("/checkout", "/checkout/:id")).toBe(false);
});
