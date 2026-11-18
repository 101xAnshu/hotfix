"use client";

import type { IncidentDetailDTO } from "@hotfix/shared";
import { ArrowClockwiseIcon, GitCommitIcon, RobotIcon, WarningIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { MarkdownText } from "@/components/common/markdown-text";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { compactNumber, percent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isWorking, useReanalyze } from "../hooks/use-incidents";

function Confidence({ value }: { value: number }) {
  const tone = value >= 0.8 ? "bg-mint" : value >= 0.5 ? "bg-warning" : "bg-destructive";
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-0.5">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn("h-3 w-1.5", i < Math.round(value * 10) ? tone : "bg-muted")}
          />
        ))}
      </div>
      <span className="font-mono text-xs text-foreground">{percent(value)}</span>
    </div>
  );
}

export function RootCauseCard({ incident }: { incident: IncidentDetailDTO }) {
  const reanalyze = useReanalyze(incident.id);
  const a = incident.analysis;
  const working = isWorking(incident.stage) && incident.stage !== "fixing";
  const commitUrl = (sha: string) =>
    `https://github.com/${incident.repo.owner}/${incident.repo.name}/commit/${sha}`;

  return (
    <section className="border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
        <h2 className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          <RobotIcon className="size-4 text-mint" /> Root cause
        </h2>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => reanalyze.mutate(undefined)}
          disabled={working || reanalyze.isPending}
        >
          {reanalyze.isPending ? <Spinner /> : <ArrowClockwiseIcon />} Re-analyze
        </Button>
      </div>

      {working ? (
        <div className="space-y-3 p-5">
          <div className="flex items-center gap-2 text-sm text-warning">
            <Spinner />{" "}
            {incident.stage === "queued"
              ? "Queued — picking this up in a moment…"
              : "Reading your code, stack trace and recent commits…"}
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : !a ? (
        <div className="p-5 text-sm text-muted-foreground">
          Not analyzed yet. Hotfix analyzes new incidents automatically when “Auto-analyze” is on
          for the project.
        </div>
      ) : a.status === "failed" ? (
        <div className="space-y-3 p-5">
          <div className="flex items-start gap-2 text-sm text-destructive">
            <WarningIcon className="mt-0.5 size-4 shrink-0" /> {a.error}
          </div>
          {/(api key|provider|AI provider)/i.test(a.error ?? "") && (
            <Button asChild variant="outline" size="sm">
              <Link href="/settings?tab=ai">Open AI settings</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-5 p-5">
          {a.summary && <p className="text-[15px] leading-relaxed text-foreground">{a.summary}</p>}
          {a.rootCause && <MarkdownText text={a.rootCause} />}
          {a.manualSteps.length > 0 && (
            <div className="border-l-2 border-warning/60 bg-warning/[0.06] px-4 py-3">
              <div className="mb-2 font-mono text-[10.5px] uppercase tracking-wide text-warning">
                Manual steps
              </div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground marker:text-faint">
                {a.manualSteps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-px border border-border bg-border text-sm sm:grid-cols-4">
            <div className="bg-card p-3">
              <dt className="font-mono text-[10px] uppercase text-faint">Confidence</dt>
              <dd className="mt-1.5">
                {a.confidence != null ? <Confidence value={a.confidence} /> : "—"}
              </dd>
            </div>
            <div className="bg-card p-3">
              <dt className="font-mono text-[10px] uppercase text-faint">Category</dt>
              <dd className="mt-1 font-mono text-xs">{a.category ?? "—"}</dd>
            </div>
            <div className="bg-card p-3">
              <dt className="font-mono text-[10px] uppercase text-faint">Suspect commit</dt>
              <dd className="mt-1 font-mono text-xs">
                {a.suspectCommit ? (
                  <a
                    href={commitUrl(a.suspectCommit)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-mint hover:underline"
                  >
                    <GitCommitIcon className="size-3.5" />
                    {a.suspectCommit.slice(0, 7)}
                  </a>
                ) : (
                  "none"
                )}
              </dd>
            </div>
            <div className="bg-card p-3">
              <dt className="font-mono text-[10px] uppercase text-faint">Model</dt>
              <dd className="mt-1 truncate font-mono text-xs" title={a.model ?? ""}>
                {a.model ?? "—"}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-faint">
            {a.filesInspected.length > 0 && <span>read {a.filesInspected.join(", ")}</span>}
            {a.durationMs != null && <span>· {(a.durationMs / 1000).toFixed(1)}s</span>}
            {a.inputTokens != null && (
              <span>
                · {compactNumber(a.inputTokens)} in / {compactNumber(a.outputTokens ?? 0)} out
                tokens
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
