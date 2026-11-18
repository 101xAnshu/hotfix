"use client";

import { useEffect, useState } from "react";
import { SectionLabel } from "@/components/common/section-label";
import { cn } from "@/lib/utils";

type Line = { text: string; tone?: "dim" | "red" | "mint" | "amber" | "cmd" };

const SCRIPT: Line[] = [
  { text: "$ npx hotfix run --fix-with claude -- npm run dev", tone: "cmd" },
  { text: "▲ Next.js 16.4.6  ·  Local: http://localhost:3000", tone: "dim" },
  { text: "✓ Ready in 412ms", tone: "dim" },
  { text: "GET /checkout 500 in 38ms", tone: "dim" },
  { text: "⨯ TypeError: Reduce of empty array with no initial value", tone: "red" },
  { text: "    at calcTotal (src/lib/cart.ts:18:27)", tone: "red" },
  { text: "", tone: "dim" },
  { text: "hotfix ▸ caught TypeError in calcTotal (src/lib/cart.ts:18)", tone: "amber" },
  { text: "hotfix ▸ reported → HF-03K  http://localhost:3000/incidents/…", tone: "amber" },
  { text: "hotfix ▸ handing off to Claude Code with the stack + context…", tone: "amber" },
  { text: "claude ▸ cart.items.reduce(fn) → cart.items.reduce(fn, 0)", tone: "dim" },
  { text: "hotfix ▸ patched src/lib/cart.ts (+1 −1). Dev server reloaded.", tone: "mint" },
  { text: "GET /checkout 200 in 22ms", tone: "mint" },
];

export function TerminalDemo() {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(SCRIPT.length);
      return;
    }
    const t = setInterval(() => setShown((n) => (n >= SCRIPT.length + 6 ? 1 : n + 1)), 650);
    return () => clearInterval(t);
  }, []);

  return (
    <section id="local" className="border-b border-border bg-surface">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 py-24 md:grid-cols-[1fr_1.25fr]">
        <div>
          <SectionLabel>Local mode</SectionLabel>
          <h2 className="heading-section mt-5 text-[34px] sm:text-[44px]">
            Wrap your dev server. Crashes fix themselves.
          </h2>
          <p className="mt-5 max-w-[440px] text-[16px] leading-relaxed text-muted-foreground">
            <code className="font-mono text-[14px] text-foreground">hotfix run</code> tails any
            command, catches stack traces from Node, Next.js, Python or Go, and reports them. Add{" "}
            <code className="font-mono text-[14px] text-foreground">--fix-with claude</code> (or{" "}
            <code className="font-mono text-[14px] text-foreground">codex</code>) to hand the crash
            straight to the coding agent you already pay for.
          </p>
          <p className="mt-4 text-sm text-faint">
            Also: <code className="font-mono">docker logs -f api | npx hotfix pipe</code>
          </p>
        </div>
        <div className="border border-border-strong bg-[#0a0a0a] shadow-2xl">
          <div className="flex h-9 items-center gap-1.5 border-b border-border px-3">
            <span className="size-2.5 bg-[#ff5f57]" />
            <span className="size-2.5 bg-[#febc2e]" />
            <span className="size-2.5 bg-[#28c840]" />
            <span className="ml-3 font-mono text-[11px] text-faint">~/code/acme-shop</span>
          </div>
          <pre className="h-[360px] overflow-hidden p-4 font-mono text-[12.5px] leading-[1.75]">
            {SCRIPT.slice(0, shown).map((l, i) => (
              <div
                key={i}
                className={cn(
                  l.tone === "cmd" && "text-foreground",
                  l.tone === "dim" && "text-faint",
                  l.tone === "red" && "text-destructive",
                  l.tone === "amber" && "text-warning",
                  l.tone === "mint" && "text-mint",
                )}
              >
                {l.text || " "}
              </div>
            ))}
            <span className="inline-block h-4 w-2 animate-blink bg-foreground/70 align-middle" />
          </pre>
        </div>
      </div>
    </section>
  );
}
