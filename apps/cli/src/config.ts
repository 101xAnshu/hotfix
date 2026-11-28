import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export interface HotfixConfig {
  url: string;
  key: string;
  environment?: string;
}

export const RC_FILE = ".hotfixrc";

function findRc(start: string): string | null {
  let dir = resolve(start);
  for (;;) {
    const candidate = join(dir, RC_FILE);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const home = join(homedir(), RC_FILE);
  return existsSync(home) ? home : null;
}

function readRc(path: string | null): Partial<HotfixConfig> {
  if (!path) return {};
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Partial<HotfixConfig>;
  } catch {
    return {};
  }
}

/** flags > env vars > nearest .hotfixrc > ~/.hotfixrc */
export function resolveConfig(
  flags: { url?: string; key?: string; env?: string },
  cwd = process.cwd(),
) {
  const rcPath = findRc(cwd);
  const rc = readRc(rcPath);
  const url = (flags.url ?? process.env.HOTFIX_URL ?? rc.url ?? "").replace(/\/+$/, "");
  const key = flags.key ?? process.env.HOTFIX_KEY ?? rc.key ?? "";
  const environment = flags.env ?? process.env.HOTFIX_ENV ?? rc.environment ?? "development";
  return { url, key, environment, rcPath };
}

export function writeRc(dir: string, config: HotfixConfig) {
  const path = join(dir, RC_FILE);
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  const git = (...args: string[]) => spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  const inWorkTree = git("rev-parse", "--is-inside-work-tree").stdout?.trim() === "true";
  const gitignore = join(dir, ".gitignore");
  const exists = existsSync(gitignore);
  const isIgnored = () => inWorkTree && git("check-ignore", "-q", "--", RC_FILE).status === 0;
  if (inWorkTree && !exists) {
    appendFileSync(gitignore, `${RC_FILE}\n`);
  } else if (exists && !isIgnored()) {
    const content = readFileSync(gitignore, "utf8");
    if (content.trimEnd().split("\n").at(-1)?.trim() !== RC_FILE) {
      const separator = content && !content.endsWith("\n") ? "\n" : "";
      appendFileSync(gitignore, `${separator}${RC_FILE}\n`);
    }
  }
  return { path, ignored: isIgnored() };
}
