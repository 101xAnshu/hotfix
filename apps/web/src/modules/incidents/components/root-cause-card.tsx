"use client";

import type { IncidentDetailDTO } from "@hotfix/shared";
import { plainDashes } from "@hotfix/shared";
import { ArrowClockwiseIcon, GitCommitIcon, RobotIcon, WarningIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { SectionHeading } from "@/components/app/primitives";
import { InlineMarkdown, MarkdownText } from "@/components/common/markdown-text";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { compactNumber, percent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isWorking, useReanalyze } from "../hooks/use-incidents";
import { EvidenceList, WhatHotfixChecked } from "./evidence-list";

function Confidence({ value }: { value: number }) {
  const tone = value >= 0.8 ? "bg-mint" : value >= 0.5 ? "bg-warning" : "bg-destructive";
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-0.5">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-3 w-1.5 rounded-[2px]",
              i < Math.round(value * 10) ? tone : "bg-white/[0.08]",
            )}
          />
        ))}
      </div>
      <span className="font-mono text-[12.5px] text-foreground tabular-nums">{percent(value)}</span>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 py-3 sm:px-4 sm:first:pl-0">
      <dt className="t-12 text-faint">{label}</dt>
      <dd className="mt-1.5 flex h-5 items-center text-foreground">{children}</dd>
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
    <section>
      <SectionHeading
        icon={<RobotIcon />}
        title="Root cause"
        actions={
          <Button
            variant="ghost"
            size="xs"
            onClick={() => reanalyze.mutate(undefined)}
            disabled={working || reanalyze.isPending}
          >
            {reanalyze.isPending ? <Spinner /> : <ArrowClockwiseIcon />} Re-analyze
          </Button>
        }
      />

      {working ? (
        <div className="space-y-3 py-4">
          <div className="flex items-center gap-2 text-sm text-warning">
            <Spinner />{" "}
            {incident.stage === "queued"
              ? "Queued. Picking this up in a moment…"
              : "Reading your code, stack trace and recent commits…"}
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : !a ? (
        <div className="py-4 text-sm text-muted-foreground">
          {incident.kind === "error"
            ? "Not analyzed yet. Hotfix analyzes new incidents automatically when “Auto-analyze” is on for the project."
            : "Detected from request metrics. Hotfix diagnoses these on its own when they follow a deploy; use Re-analyze to ask it now."}
        </div>
      ) : a.status === "failed" ? (
        <div className="py-5">
          <div className="flex items-start gap-3 rounded-lg bg-destructive/[0.06] px-4 py-3 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--destructive)_16%,transparent)]">
            <WarningIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <p className="t-14 font-medium text-foreground">The diagnosis didn't finish</p>
              <p className="t-13 mt-0.5 text-pretty text-muted-foreground">
                {plainDashes(a.error ?? "")}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => reanalyze.mutate(undefined)}
                  disabled={reanalyze.isPending}
                >
                  {reanalyze.isPending ? <Spinner /> : <ArrowClockwiseIcon />} Try again
                </Button>
                {/(api key|provider|AI provider|rate limit)/i.test(a.error ?? "") && (
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/settings?tab=ai">Open AI settings</Link>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6 py-5">
          <div className="space-y-4">
            {a.summary && (
              <p className="text-[15px] leading-relaxed text-pretty text-foreground">
                <InlineMarkdown text={a.summary} />
              </p>
            )}
            <dl className="grid grid-cols-2 border-y border-border/70 sm:grid-cols-4 sm:divide-x sm:divide-border/70">
              <Meta label="Confidence">
                {a.confidence != null ? (
                  <Confidence value={a.confidence} />
                ) : (
                  <span className="text-faint">Unknown</span>
                )}
              </Meta>
              <Meta label="Category">
                <span className="font-mono text-[12.5px]">{a.category ?? "unknown"}</span>
              </Meta>
              <Meta label="Suspect commit">
                {a.suspectCommit ? (
                  <a
                    href={commitUrl(a.suspectCommit)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[12.5px] text-foreground transition-colors duration-150 hover:text-mint"
                  >
                    <GitCommitIcon className="size-3.5 text-faint" />
                    {a.suspectCommit.slice(0, 7)}
                  </a>
                ) : (
                  <span className="text-faint">None</span>
                )}
              </Meta>
              <Meta label="Model">
                <span className="block truncate font-mono text-[12.5px]" title={a.model ?? ""}>
                  {a.model ?? "unknown"}
                </span>
              </Meta>
            </dl>
          </div>
          {a.rootCause && <MarkdownText text={a.rootCause} />}
          <EvidenceList analysis={a} repo={incident.repo} />
          {a.manualSteps.length > 0 && (
            <div className="rounded-lg bg-warning/[0.06] px-4 py-3 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--warning)_14%,transparent)]">
              <div className="t-13 mb-2 font-medium text-warning">Manual steps</div>
              <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground marker:text-faint">
                {a.manualSteps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-2">
            <WhatHotfixChecked trace={a.trace} />
            <div className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-[11px] text-faint">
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
        </div>
      )}
    </section>
  );
}
