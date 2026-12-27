const STRIP_PREFIXES = [
  /^file:\/\//,
  /^webpack-internal:\/\/\//,
  /^webpack:\/\/[^/]*\//,
  /^\((?:rsc|ssr|app-pages-browser|action-browser|middleware|instrument|api|shared)\)\//,
  /^\.\//,
  /^\/var\/task\//,
  /^\/usr\/src\/app\//,
  /^\/app\//,
  /^\/workspace\//,
  /^\/opt\/render\/project\/src\//,
  /^\/home\/[^/]+\/(?:[^/]+\/)*?(?=(?:src|app|lib|pages|server|api|packages|apps)\/)/,
  /^\/Users\/[^/]+\/(?:[^/]+\/)*?(?=(?:src|app|lib|pages|server|api|packages|apps)\/)/,
  /^[A-Za-z]:\\/,
];

/** Turn a stack-frame file reference into a repo-ish relative path. */
export function normalizeFramePath(file: string): string {
  let p = file
    .trim()
    .replace(/\\/g, "/")
    .replace(/[?#].*$/, "");
  // Repeat because some paths stack prefixes: "webpack-internal:///(rsc)/./src/app/page.tsx"
  for (let i = 0; i < 4; i++) {
    const before = p;
    for (const re of STRIP_PREFIXES) p = p.replace(re, "");
    if (p === before) break;
  }
  return p.replace(/^\/+/, "");
}

const CODE_EXTS = ["ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts"];

function withAltExtensions(path: string): string[] {
  const m = /^(.*)\.(\w+)$/.exec(path);
  if (!m || !CODE_EXTS.includes(m[2]!)) return [path];
  return [path, ...CODE_EXTS.filter((e) => e !== m[2]).map((e) => `${m[1]}.${e}`)];
}

/**
 * Finds the repository file a stack frame refers to, by longest path-suffix match against the
 * repo tree. Returns null when nothing (or nothing unambiguous) matches. The tree is indexed by
 * file name on first use, so resolve all frames of one tree with one resolver.
 */
export function createRepoPathResolver(
  repoPaths: readonly string[],
  pathPrefix = "",
): (framePath: string) => string | null {
  const prefix = pathPrefix.replace(/^\/+|\/+$/g, "");
  let byName: Map<string, string[]> | undefined;

  return (framePath) => {
    const normalized = normalizeFramePath(framePath);
    if (!normalized || normalized.includes("node_modules/") || normalized.startsWith(".next/"))
      return null;

    byName ??= indexByName(
      prefix ? repoPaths.filter((p) => p.startsWith(`${prefix}/`)) : repoPaths,
    );
    for (const variant of withAltExtensions(normalized)) {
      const segments = variant.split("/").filter(Boolean);
      const candidates = byName.get(segments.at(-1) ?? "");
      if (!candidates) continue;
      for (let k = segments.length; k >= 1; k--) {
        const suffix = segments.slice(-k).join("/");
        const matches = candidates.filter((p) => p === suffix || p.endsWith(`/${suffix}`));
        if (matches.length === 1) return matches[0]!;
        if (matches.length > 1) {
          // Prefer exact path, then the shortest (least nested) match when we matched 2+ segments.
          const exact = matches.find((p) => p === suffix);
          if (exact) return exact;
          if (k >= 2) return [...matches].sort((a, b) => a.length - b.length)[0]!;
          break; // basename-only and ambiguous → try next extension variant
        }
      }
    }
    return null;
  };
}

function indexByName(paths: readonly string[]): Map<string, string[]> {
  const byName = new Map<string, string[]>();
  for (const path of paths) {
    const name = path.slice(path.lastIndexOf("/") + 1);
    const same = byName.get(name);
    if (same) same.push(path);
    else byName.set(name, [path]);
  }
  return byName;
}

/** Resolves a single frame; see `createRepoPathResolver` for several frames of one tree. */
export function resolveRepoPath(
  framePath: string,
  repoPaths: readonly string[],
  pathPrefix = "",
): string | null {
  return createRepoPathResolver(repoPaths, pathPrefix)(framePath);
}
