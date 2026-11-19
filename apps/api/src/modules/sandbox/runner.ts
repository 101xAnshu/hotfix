/**
 * Optional checks for repos without CI: run the project's own commands (typed in by the user,
 * never by the AI) against the PR's code in a throwaway sandbox. Hotfix itself never runs them.
 */

export interface SandboxCommands {
  /** Runs with network access (package installs). */
  install: string | null;
  /** Typecheck / build. Network is off from here on. */
  build: string | null;
  /** Tests. `{files}` is replaced with the changed files, shell-quoted. */
  test: string | null;
}

export interface SandboxStep {
  name: "install" | "build" | "test";
  command: string;
  exitCode: number | null;
  /** Last lines of stdout + stderr. */
  output: string;
  ms: number;
}

export interface SandboxResult {
  status: "passed" | "failed" | "error";
  steps: SandboxStep[];
  /** Why the run itself broke (status "error"). */
  error?: string;
  durationMs: number;
}

export interface SandboxRunInput {
  /** gzip tarball of the repo at the PR's head commit (GitHub's archive format). */
  tarball: ArrayBuffer;
  commands: SandboxCommands;
  changedFiles: string[];
}

export interface SandboxRunner {
  readonly name: string;
  run(input: SandboxRunInput): Promise<SandboxResult>;
}

/** Hard limit for a whole run. */
export const SANDBOX_TIMEOUT_MS = 5 * 60_000;
/** Largest repo archive Hotfix uploads. */
export const MAX_TARBALL_BYTES = 150 * 1024 * 1024;

const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** Expand `{files}` with the changed files (safe paths only, shell-quoted). */
export function expandCommand(command: string, changedFiles: string[]): string {
  if (!command.includes("{files}")) return command;
  const safe = changedFiles.filter((f) => !f.includes("..") && !f.startsWith("/"));
  return command.replaceAll("{files}", safe.map(shellQuote).join(" "));
}

export function tail(text: string, lines = 60, chars = 4000): string {
  return text.split("\n").slice(-lines).join("\n").slice(-chars);
}

/** One line for the fix card / chat, plus the failing step's output for the repair prompt. */
export function describeSandboxResult(r: SandboxResult): {
  summary: string;
  failure: string | null;
} {
  if (r.status === "passed")
    return {
      summary: `Sandbox checks passed (${r.steps.map((s) => s.name).join(", ")})`,
      failure: null,
    };
  if (r.status === "error")
    return {
      summary: `The sandbox run didn't finish: ${r.error ?? "unknown error"}`,
      failure: null,
    };
  const failed = r.steps.find((s) => s.exitCode !== 0);
  return {
    summary: `Sandbox ${failed?.name ?? "check"} failed (\`${failed?.command ?? ""}\` exited ${failed?.exitCode ?? "?"})`,
    failure: failed ? `## ${failed.name}: ${failed.command}\n${failed.output}` : null,
  };
}
