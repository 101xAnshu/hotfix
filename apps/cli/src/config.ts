import { existsSync, readFileSync, writeFileSync } from "node:fs";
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

export function writeRc(dir: string, config: HotfixConfig): string {
  const path = join(dir, RC_FILE);
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
  // The ingest key is a secret — keep it out of git.
  const gitignore = join(dir, ".gitignore");
  if (existsSync(gitignore)) {
    const content = readFileSync(gitignore, "utf8");
    if (!content.split("\n").some((l) => l.trim() === RC_FILE)) {
      writeFileSync(gitignore, `${content.replace(/\n?$/, "\n")}${RC_FILE}\n`);
    }
  }
  return path;
}
