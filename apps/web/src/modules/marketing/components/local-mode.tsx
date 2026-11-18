"use client";

import { useEffect, useState } from "react";
import { SectionLabel } from "@/components/common/section-label";
import { cn } from "@/lib/utils";
import { INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { Section } from "./frame";

type Line = { text: string; tone?: "dim" | "red" | "mint" | "amber" | "cmd" };

const SCRIPT: Line[] = [
  { text: "$ npx hotfix run --fix-with claude -- npm run dev", tone: "cmd" },
  { text: "  ready on http://localhost:3000", tone: "dim" },
  { text: "  GET /checkout 500 in 38ms", tone: "dim" },
  { text: "TypeError: Reduce of empty array with no initial value", tone: "red" },
  { text: "    at calcTotal (src/lib/cart.ts:18:27)", tone: "red" },
  { text: "hotfix ▸ caught TypeError in calcTotal", tone: "amber" },
  { text: "hotfix ▸ reported → HF-03K", tone: "amber" },
  { text: "hotfix ▸ handing the crash to Claude Code…", tone: "amber" },
  { text: "claude ▸ added initial value 0 to reduce()", tone: "dim" },
  { text: "hotfix ▸ patched src/lib/cart.ts (+1 −1)", tone: "mint" },
  { text: "  GET /checkout 200 in 22ms", tone: "mint" },
];

const POINTS = [
  ["Node, Next.js, Bun, Python, Go", "stack traces detected as they print"],
  ["--fix-with claude | codex", "uses the coding agent you already pay for"],
  ["hotfix pipe", "works on docker, kubectl or journalctl output"],
];

export function LocalMode() {
  const [shown, setShown] = useState(1);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(SCRIPT.length);
      return;
    }
    const t = setInterval(() => setShown((n) => (n >= SCRIPT.length + 5 ? 1 : n + 1)), 700);
    return () => clearInterval(t);
  }, []);

  return (
    <Section id="local" index="05">
      <div className="grid md:grid-cols-2">
        <div className="flex min-w-0 flex-col justify-center border-b border-border px-6 py-16 sm:px-12 md:border-r md:border-b-0">
          <SectionLabel className="self-start">Local mode</SectionLabel>
          <h2 className="heading-section mt-5 text-[30px] sm:text-[38px]">
            Crashes on your laptop
            <br />
            <span className="text-muted-foreground/60">fix themselves too.</span>
          </h2>
          <p className="mt-4 max-w-[420px] text-[15px] leading-relaxed text-muted-foreground">
            Wrap your dev server. Output passes through untouched; when something throws, Hotfix
            catches it, reports it and can hand it straight to your coding agent.
          </p>
          <dl className="mt-8 space-y-3">
            {POINTS.map(([k, v]) => (
              <div key={k} className="border-l-2 border-mint/50 pl-3">
                <dt className="font-mono text-[12.5px] text-foreground">{k}</dt>
                <dd className="text-sm text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
          <CopyCommand command={INSTALL_CMD} className="mt-8 max-w-full self-start" />
        </div>
        <div className="flex min-w-0 items-center bg-surface p-6 sm:p-10">
          <div className="w-full border border-border-strong bg-[#0a0a0a]">
            <div className="flex h-9 items-center justify-between border-b border-border px-3 font-mono text-[11px] text-faint">
              <span>~/code/shop</span>
              <span>zsh</span>
            </div>
            <pre className="h-[330px] overflow-hidden p-4 font-mono text-[12px] leading-[1.8]">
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
                  {l.text}
                </div>
              ))}
              <span className="inline-block h-3.5 w-1.5 animate-pulse bg-foreground/70 align-middle" />
            </pre>
          </div>
        </div>
      </div>
    </Section>
  );
}
