import { describe, expect, test } from "bun:test";
import { decrypt, encrypt, signToken, verifyToken } from "../src/lib/crypto";
import { stripLineNumbers, validateEdits } from "../src/modules/analysis/analysis.service";
import type { RepoContext } from "../src/modules/analysis/context";
import { branchName, pullRequestBody } from "../src/modules/fixes/fixes.service";
import { extractJson } from "../src/modules/llm/openai";
import { renderTelegram } from "../src/modules/notifications/senders/telegram";

describe("crypto", () => {
  test("encrypt/decrypt round-trips and is randomized", () => {
    const a = encrypt("sk-ant-secret");
    expect(a).not.toBe(encrypt("sk-ant-secret"));
    expect(decrypt(a)).toBe("sk-ant-secret");
  });

  test("signed tokens reject tampering and expiry", () => {
    const token = signToken({ a: "merge", i: "inc_1" }, 60);
    expect(verifyToken<{ a: string }>(token)?.a).toBe("merge");
    expect(verifyToken(`${token}x`)).toBeNull();
    expect(verifyToken(signToken({ a: "merge" }, -1))).toBeNull();
  });
});

const ctx = (content: string): RepoContext => ({
  baseSha: "abc",
  files: [
    { path: "src/a.ts", content, shown: content, startLine: 1, partial: false, frameLines: [2] },
  ],
  allPaths: ["src/a.ts", "src/b.ts"],
  recentCommits: [],
  suspectDiffs: [],
  manifest: null,
  notes: [],
});

describe("validateEdits", () => {
  const file = "export function f(u) {\n  return u.email;\n}\n";

  test("accepts exact edits and tolerates copied line-number prefixes", async () => {
    const res = await validateEdits(
      [
        {
          path: "src/a.ts",
          search: "    2|   return u.email;",
          replace: "    2|   return u?.email;",
        },
      ],
      ctx(file),
      async () => null,
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.fix.diff).toContain("+  return u?.email;");
  });

  test("fetches repo files that weren't in context", async () => {
    const res = await validateEdits(
      [{ path: "src/b.ts", search: "const x = 1;", replace: "const x = 2;" }],
      ctx(file),
      async (p) => (p === "src/b.ts" ? "const x = 1;\n" : null),
    );
    expect(res.ok).toBe(true);
  });

  test("reports errors for search blocks that don't match", async () => {
    const res = await validateEdits(
      [{ path: "src/a.ts", search: "nope", replace: "x" }],
      ctx(file),
      async () => null,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors[0]).toContain("not found");
  });

  test("stripLineNumbers leaves normal code alone", () => {
    expect(stripLineNumbers("a | b\nc")).toBe("a | b\nc");
  });
});

describe("pull requests", () => {
  test("branch names are short and safe", () => {
    expect(branchName(42, "TypeError: Cannot read 'email' of undefined in getUser()")).toBe(
      "hotfix/hf-016-typeerror-cannot-read-email-of-undefined",
    );
  });

  test("PR body includes root cause, stats and incident link", () => {
    const body = pullRequestBody({
      shortId: "HF-001",
      incidentId: "inc_1",
      summary: "Login page crashes",
      rootCause: "`session` is null",
      explanation: "Guard the null session",
      confidence: 0.91,
      occurrences: 12,
      model: "claude-opus-5-5",
      stats: { additions: 2, deletions: 1, files: 1 },
    });
    expect(body).toContain("91%");
    expect(body).toContain("https://hotfix.example.com/incidents/inc_1");
    expect(body).toContain("+2 −1 in 1 file(s)");
  });
});

describe("llm json extraction", () => {
  test("handles fenced and prose-wrapped JSON", () => {
    expect(extractJson('Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a":{"b":2}} hope this helps')).toEqual({ a: { b: 2 } });
  });
});

describe("telegram rendering", () => {
  test("escapes HTML and builds callback + link rows", () => {
    const { text, reply_markup } = renderTelegram({
      kind: "pr_opened",
      emoji: "🩹",
      heading: "Fix ready",
      title: "HF-001 · <script>",
      subtitle: "acme · production",
      sections: [{ label: "Root cause", text: "`user` is **null**" }],
      footer: "PR #4",
      buttons: [
        { label: "✅ Merge", callback: "m:fix1", url: "https://x/a/t" },
        { label: "🔗 PR", url: "https://github.com/a/b/pull/4" },
      ],
      incidentUrl: "https://hotfix.example.com/incidents/1",
      prUrl: "https://github.com/a/b/pull/4",
      color: 0,
    });
    expect(text).toContain("&lt;script&gt;");
    expect(text).toContain("<code>user</code> is <b>null</b>");
    expect(reply_markup).toEqual({
      inline_keyboard: [
        [{ text: "✅ Merge", callback_data: "m:fix1" }],
        [{ text: "🔗 PR", url: "https://github.com/a/b/pull/4" }],
      ],
    });
  });
});
