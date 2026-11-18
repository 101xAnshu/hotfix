"use client";

import { useState } from "react";
import { SectionLabel } from "@/components/common/section-label";
import { cn } from "@/lib/utils";
import { Section, SectionIntro } from "./frame";

interface Segment {
  label: string;
  minutes: number;
}

const CASES: { tab: string; manual: Segment[]; hotfix: Segment[] }[] = [
  {
    tab: "Null crash at 3am",
    manual: [
      { label: "Page wakes you", minutes: 15 },
      { label: "Find the logs", minutes: 25 },
      { label: "Reproduce", minutes: 60 },
      { label: "Fix + PR", minutes: 45 },
      { label: "Review", minutes: 35 },
    ],
    hotfix: [
      { label: "Caught", minutes: 0.1 },
      { label: "Root cause", minutes: 0.4 },
      { label: "PR", minutes: 0.2 },
      { label: "You tap merge", minutes: 3 },
    ],
  },
  {
    tab: "Bad deploy",
    manual: [
      { label: "Users report it", minutes: 40 },
      { label: "Bisect commits", minutes: 50 },
      { label: "Revert or patch", minutes: 30 },
      { label: "Review", minutes: 20 },
    ],
    hotfix: [
      { label: "Caught", minutes: 0.1 },
      { label: "Suspect commit", minutes: 0.5 },
      { label: "PR", minutes: 0.2 },
      { label: "You tap merge", minutes: 3 },
    ],
  },
  {
    tab: "Webhook retries",
    manual: [
      { label: "Retries pile up", minutes: 90 },
      { label: "Dig through Sentry", minutes: 30 },
      { label: "Fix + PR", minutes: 40 },
      { label: "Review", minutes: 25 },
    ],
    hotfix: [
      { label: "Caught", minutes: 0.1 },
      { label: "Root cause", minutes: 0.4 },
      { label: "PR", minutes: 0.2 },
      { label: "You tap merge", minutes: 3 },
    ],
  },
];

function fmt(min: number) {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

function Bar({
  segments,
  scale,
  tone,
}: {
  segments: Segment[];
  scale: number;
  tone: "slow" | "fast";
}) {
  return (
    <div className="flex h-11 w-full gap-px bg-border/0">
      {segments.map((s) => (
        <div
          key={s.label}
          className={cn(
            "flex min-w-[64px] items-center overflow-hidden px-2.5 text-xs whitespace-nowrap transition-[flex-grow] duration-700",
            tone === "slow" ? "bg-muted text-muted-foreground" : "bg-mint/15 text-mint",
          )}
          style={{ flexGrow: Math.max(s.minutes / scale, 0.0001), flexBasis: 0 }}
          title={`${s.label}: ${fmt(s.minutes)}`}
        >
          <span className="truncate">{s.label}</span>
        </div>
      ))}
    </div>
  );
}

export function TimeCompare() {
  const [i, setI] = useState(0);
  const c = CASES[i]!;
  const manual = c.manual.reduce((a, s) => a + s.minutes, 0);
  const fast = c.hotfix.reduce((a, s) => a + s.minutes, 0);

  return (
    <Section index="03">
      <div className="relative overflow-hidden bg-surface px-6 py-20 sm:px-12">
        <div className="pointer-events-none absolute inset-0 bg-dots opacity-60" />
        <div className="relative">
          <SectionIntro
            label={<SectionLabel>Time to fix</SectionLabel>}
            title="Hours of digging,"
            muted="down to one tap."
          />
          <div className="mt-10 flex flex-wrap gap-1.5">
            {CASES.map((cs, idx) => (
              <button
                key={cs.tab}
                type="button"
                onClick={() => setI(idx)}
                className={cn(
                  "h-8 border px-3 text-[13px] transition-colors",
                  idx === i
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {cs.tab}
              </button>
            ))}
          </div>

          <div className="mt-8 space-y-8">
            <div>
              <div className="mb-2.5 flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">The usual way</span>
                <span className="heading-section text-2xl text-muted-foreground">
                  {fmt(manual)}
                </span>
              </div>
              <Bar segments={c.manual} scale={manual} tone="slow" />
            </div>
            <div>
              <div className="mb-2.5 flex items-baseline justify-between">
                <span className="text-sm text-foreground">With Hotfix</span>
                <span className="heading-section text-2xl text-mint">{fmt(fast)}</span>
              </div>
              <div style={{ width: `${Math.max(18, (fast / manual) * 100 * 6)}%` }}>
                <Bar segments={c.hotfix} scale={fast} tone="fast" />
              </div>
            </div>
          </div>
          <p className="mt-6 text-xs text-faint">
            Illustrative timings for a typical small team. Your on-call mileage will vary.
          </p>
        </div>
      </div>
    </Section>
  );
}
