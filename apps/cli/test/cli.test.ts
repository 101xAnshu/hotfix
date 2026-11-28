import { describe, expect, test } from "bun:test";
import { buildFixPrompt } from "../src/agents";
import { parseArgs } from "../src/args";
import { LogWatcher, lineSplitter } from "../src/watcher";

describe("parseArgs", () => {
  test("splits command, flags and passthrough", () => {
    const a = parseArgs([
      "run",
      "--fix-with",
      "claude",
      "--no-report",
      "--env=staging",
      "--",
      "npm",
      "run",
      "dev",
    ]);
    expect(a.command).toBe("run");
    expect(a.flags).toEqual({ "fix-with": "claude", report: false, env: "staging" });
    expect(a.rest).toEqual(["npm", "run", "dev"]);
  });

  test("boolean flags don't swallow the next positional", () => {
    const a = parseArgs(["pipe", "--quiet", "extra"], ["quiet"]);
    expect(a.flags.quiet).toBe(true);
    expect(a.positionals).toEqual(["extra"]);
  });
});

describe("LogWatcher", () => {
  test("detects errors across chunks and de-duplicates repeats", () => {
    const seen: string[] = [];
    const w = new LogWatcher((err) => seen.push(err.message), { idleMs: 5 });
    const lines = lineSplitter((t) => w.feed(t));
    lines.push("server up\nTypeError: boom\n    at f (/app/src/a.ts:1:1)\n");
    lines.push("ok\nTypeError: boom\n    at f (/app/src/a.ts:1:1)\nok\n");
    lines.end();
    w.flush();
    expect(seen).toEqual(["boom"]);
  });
});

describe("buildFixPrompt", () => {
  test("includes the error, the stack and the guardrails", () => {
    const p = buildFixPrompt(
      {
        errorType: "TypeError",
        message: "boom",
        stack: "TypeError: boom\n    at f (src/a.ts:1:1)",
        frames: [],
        level: "error",
      },
      "npm run dev",
      "http://localhost:3000/incidents/1",
    );
    expect(p).toContain("TypeError: boom");
    expect(p).toContain("npm run dev");
    expect(p).toContain("smallest correct fix");
    expect(p).toContain("http://localhost:3000/incidents/1");
  });
});

test("writeRc confirms whether git ignores the key", async () => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { writeRc } = await import("../src/config");
  const dir = mkdtempSync(join(tmpdir(), "hotfix-init-"));
  const config = { url: "http://localhost", key: "test" };
  try {
    expect(writeRc(dir, config).ignored).toBe(false);
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir });
    git("init", "-q");
    expect(writeRc(dir, config).ignored).toBe(true);
    expect(writeRc(dir, config).ignored).toBe(true);
    expect(readFileSync(join(dir, ".gitignore"), "utf8")).toBe(".hotfixrc\n");
    git("add", "-f", ".hotfixrc");
    expect(writeRc(dir, config).ignored).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
