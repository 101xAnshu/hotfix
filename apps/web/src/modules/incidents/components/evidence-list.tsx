"use client";

import type { AnalysisDTO, IncidentDetailDTO, TraceStep, VerifiedEvidence } from "@hotfix/shared";
import {
  ArrowSquareOutIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CpuIcon,
  FileCodeIcon,
  GitCommitIcon,
  ListChecksIcon,
  PulseIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

type Repo = IncidentDetailDTO["repo"];

function sourceLink(e: VerifiedEvidence, repo: Repo): string | null {
  const base = `https://github.com/${repo.owner}/${repo.name}`;
  if (e.kind === "commit" && /^[0-9a-f]{7,40}$/i.test(e.ref)) return `${base}/commit/${e.ref}`;
  if (e.kind === "file") {
    const m = /^(.+):(\d+)-(\d+)$/.exec(e.ref);
    if (m)
      return `${base}/blob/${encodeURIComponent(repo.defaultBranch)}/${m[1]}#L${m[2]}${m[3] !== m[2] ? `-L${m[3]}` : ""}`;
  }
  return null;
}

function refLabel(e: VerifiedEvidence): string {
  if (e.kind === "commit") return e.ref.slice(0, 7);
  if (e.kind === "file") return e.ref.replace(/:(\d+)-\1$/, ":$1");
  return e.kind === "log" ? "log line" : "event";
}

const KIND_ICON = {
  file: FileCodeIcon,
  commit: GitCommitIcon,
  event: PulseIcon,
  log: PulseIcon,
} as const;

export function EvidenceList({ analysis, repo }: { analysis: AnalysisDTO; repo: Repo }) {
  const items = analysis.evidence;
  if (items.length === 0) return null;
  const ok = items.filter((e) => e.verified).length;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-xs text-faint">Evidence</h3>
        <span className={cn("text-xs", ok === 0 ? "text-warning" : "text-faint")}>
          {ok}/{items.length} checked against your code
        </span>
      </div>
      <ul className="grid gap-1.5">
        {items.map((e, i) => {
          const Icon = KIND_ICON[e.kind];
          const href = sourceLink(e, repo);
          return (
            <li
              key={`${e.ref}-${i}`}
              className="rounded-lg bg-white/[0.03] px-3 py-2.5 shadow-[0_0_0_1px_rgb(255_255_255/0.05)]"
            >
              <div className="flex items-start gap-2">
                {e.verified ? (
                  <CheckCircleIcon
                    weight="fill"
                    className="mt-0.5 size-4 shrink-0 text-mint"
                    aria-label="Verified"
                  />
                ) : (
                  <WarningCircleIcon
                    weight="fill"
                    className="mt-0.5 size-4 shrink-0 text-warning"
                    aria-label="Not verified"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">{e.claim}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-faint">
                    <Icon className="size-3.5" />
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-mint hover:underline"
                      >
                        {refLabel(e)} <ArrowSquareOutIcon className="size-3" />
                      </a>
                    ) : (
                      <span>{refLabel(e)}</span>
                    )}
                    {!e.verified && <span className="text-warning">· {e.reason}</span>}
                  </div>
                  {e.excerpt && (
                    <pre className="scrollbar-thin mt-2 overflow-x-auto rounded-md bg-surface px-2.5 py-1.5 font-mono text-[11.5px] text-muted-foreground">
                      {e.excerpt}
                    </pre>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const STEP_ICON: Record<TraceStep["kind"], typeof FileCodeIcon> = {
  file: FileCodeIcon,
  commit: GitCommitIcon,
  event: PulseIcon,
  model: CpuIcon,
  check: ListChecksIcon,
};

export function WhatHotfixChecked({ trace }: { trace: TraceStep[] }) {
  if (trace.length === 0) return null;
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex items-center gap-1.5 text-xs text-faint transition-colors hover:text-muted-foreground">
        <CaretRightIcon className="size-3 transition-transform group-data-[state=open]:rotate-90" />
        What Hotfix checked ({trace.length} steps)
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="mt-2 grid gap-1 border-l border-border/70 pl-3">
          {trace.map((s, i) => {
            const Icon = STEP_ICON[s.kind];
            return (
              <li key={`${s.label}-${i}`} className="flex items-start gap-2 text-xs">
                <Icon className="mt-px size-3.5 shrink-0 text-faint" />
                <span className="min-w-0 flex-1">
                  <span className="text-muted-foreground">{s.label}</span>
                  {s.detail && (
                    <span className="ml-1.5 font-mono text-[11px] break-words text-faint">
                      {s.detail}
                    </span>
                  )}
                </span>
                {s.ms != null && s.ms > 0 && (
                  <span className="shrink-0 font-mono text-[11px] text-faint tabular-nums">
                    {s.ms >= 1000 ? `${(s.ms / 1000).toFixed(1)}s` : `${s.ms}ms`}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
