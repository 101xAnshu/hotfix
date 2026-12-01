"use client";

import type { FixDTO } from "@hotfix/shared";
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  MinusCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const HEADLINE: Record<NonNullable<FixDTO["ciStatus"]>, { text: string; className: string }> = {
  unknown: { text: "CI status unknown", className: "text-warning" },
  pending: { text: "Waiting for your CI", className: "text-warning" },
  passed: { text: "CI passed", className: "text-mint" },
  failed: { text: "CI failed", className: "text-destructive" },
  none: {
    text: "No CI ran on this PR, so the fix is untested",
    className: "text-muted-foreground",
  },
};

function StateIcon({ state }: { state: NonNullable<FixDTO["ciStatus"]> }) {
  if (state === "pending") return <CircleNotchIcon className="size-4 animate-spin text-warning" />;
  if (state === "passed") return <CheckCircleIcon weight="fill" className="size-4 text-mint" />;
  if (state === "failed") return <XCircleIcon weight="fill" className="size-4 text-destructive" />;
  return <MinusCircleIcon className="size-4 text-faint" />;
}

/** The repo's own CI on Hotfix's PR. Merge is offered once it passed (or there is none). */
export function CiPanel({ fix }: { fix: FixDTO }) {
  if (!fix.ciStatus || !fix.prNumber) return null;
  const head = HEADLINE[fix.ciStatus];
  return (
    <div className="rounded-lg bg-white/[0.03] px-3 py-2.5 shadow-[0_0_0_1px_rgb(255_255_255/0.05)]">
      <div className="flex items-center gap-2 text-sm">
        <StateIcon state={fix.ciStatus} />
        <span className={cn("font-medium", head.className)}>
          {fix.ciStatus === "passed" && fix.ciSummary
            ? fix.ciSummary
            : fix.ciStatus === "none" && fix.ciSummary
              ? `Untested: ${fix.ciSummary}`
              : head.text}
        </span>
        {fix.ciAttempts > 0 && (
          <span className="text-xs text-faint">
            · after {fix.ciAttempts} corrected patch{fix.ciAttempts === 1 ? "" : "es"}
          </span>
        )}
      </div>
      {(fix.ciStatus === "failed" || fix.ciStatus === "unknown") && fix.ciSummary && (
        <pre className="scrollbar-thin mt-2 max-h-40 overflow-auto rounded-md bg-surface px-2.5 py-1.5 font-mono text-[11.5px] whitespace-pre-wrap text-muted-foreground">
          {fix.ciSummary}
        </pre>
      )}
      {fix.ciChecks.length > 0 && (
        <ul className="mt-2 grid gap-1">
          {fix.ciChecks.map((c) => (
            <li key={c.name} className="flex items-center gap-2 text-xs">
              <StateIcon state={c.state} />
              {c.url ? (
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-w-0 items-center gap-1 truncate text-muted-foreground hover:text-foreground hover:underline"
                >
                  {c.name} <ArrowSquareOutIcon className="size-3 shrink-0" />
                </a>
              ) : (
                <span className="truncate text-muted-foreground">{c.name}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
