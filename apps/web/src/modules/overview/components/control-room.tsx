"use client";

import type { EventSource, IncidentSummaryDTO, OverviewStatsDTO, Severity } from "@hotfix/shared";
import {
  ArrowRightIcon,
  BroadcastIcon,
  CalendarBlankIcon,
  CircleNotchIcon,
  FolderIcon,
  GitMergeIcon,
  PlusIcon,
  SirenIcon,
} from "@phosphor-icons/react";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import Link from "next/link";
import { CodePanel, filesFromDiff } from "@/components/common/code-panel";
import { StatusPill } from "@/components/common/status-pill";
import { Skeleton } from "@/components/ui/skeleton";
import { compactNumber, formatDuration, timeAgo } from "@/lib/format";
import { HighlightedLine } from "@/lib/highlight";
import { cn } from "@/lib/utils";
import { useIncident } from "@/modules/incidents/hooks/use-incidents";
import { useProjects } from "@/modules/projects/hooks/use-projects";

export const SOURCE_COLORS: Record<EventSource, string> = {
  vercel: "#ededed",
  sentry: "#a78bfa",
  cli: "#3eeba3",
  docker: "#60a5fa",
  http: "#f5b544",
};

const SEVERITY_TILE: Record<Severity, string> = {
  critical: "bg-destructive text-white",
  high: "bg-destructive/20 text-destructive",
  medium: "bg-warning/15 text-warning",
  low: "bg-muted text-muted-foreground",
};

export function Panel({
  icon,
  title,
  subtitle,
  action,
  children,
  className,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col border border-border bg-card", className)}>
      <header className="flex min-h-14 items-center gap-3 border-b border-border px-4">
        <span className="flex size-8 shrink-0 items-center justify-center bg-muted text-muted-foreground">
          {icon}
        </span>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="truncate text-[14px] font-medium">{title}</span>
          {subtitle && (
            <>
              <span className="h-4 w-px shrink-0 bg-border-strong" />
              <span className="truncate text-[14px] text-muted-foreground">{subtitle}</span>
            </>
          )}
        </div>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

/* ── Stat strip ─────────────────────────────────────────────────────────── */

export function StatStrip({ stats }: { stats?: OverviewStatsDTO }) {
  const hot = stats ? stats.bySeverity.critical + stats.bySeverity.high : 0;
  const latest = stats?.signals[0];
  const cells = [
    {
      icon: (
        <CircleNotchIcon
          className={cn("size-4 text-mint", stats?.workingCount && "animate-spin")}
        />
      ),
      label: "Hotfix working",
      value: stats ? `${stats.workingCount} active` : "",
      caption: stats ? `${stats.inFlight.length} in the pipeline` : "",
    },
    {
      icon: <SirenIcon className="size-4 text-destructive" />,
      label: "Open incidents",
      value: stats ? `${stats.openIncidents} open` : "",
      caption: stats ? (hot ? `${hot} high or critical` : "Nothing urgent") : "",
    },
    {
      icon: <BroadcastIcon className="size-4 text-info" />,
      label: "Last signal",
      value: stats ? timeAgo(stats.lastEventAt) : "",
      caption: latest ? `${latest.source} · ${latest.projectName}` : "No events yet",
    },
    {
      icon: <GitMergeIcon className="size-4 text-mint" />,
      label: "Merged this week",
      value: stats ? `${stats.prsMerged7d} ${stats.prsMerged7d === 1 ? "fix" : "fixes"}` : "",
      caption: stats ? `Mean time to fix ${formatDuration(stats.meanTimeToFixMinutes)}` : "",
    },
  ];
  return (
    <div className="grid border border-border bg-card sm:grid-cols-2 xl:grid-cols-4">
      {cells.map((c) => (
        <div
          key={c.label}
          className="border-b border-border p-5 last:border-b-0 sm:border-r xl:border-b-0 xl:last:border-r-0"
        >
          <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
            {c.icon}
            {c.label}
          </div>
          {stats ? (
            <>
              <div className="heading-section mt-3 text-[26px] text-foreground">{c.value}</div>
              <div className="mt-1 truncate text-[13px] text-faint">{c.caption}</div>
            </>
          ) : (
            <Skeleton className="mt-3 h-12 w-32" />
          )}
        </div>
      ))}
    </div>
  );
}

/* ── In-flight incident card ────────────────────────────────────────────── */

export function InFlightCard({ summary }: { summary: IncidentSummaryDTO }) {
  const { data: incident } = useIncident(summary.id);
  const diff = incident?.fix?.diff;
  const stack = incident?.latestEvent?.stack;

  return (
    <Panel
      icon={
        <span
          className={cn(
            "flex size-8 items-center justify-center font-mono text-[10px] font-semibold",
            SEVERITY_TILE[summary.severity],
          )}
        >
          {{ critical: "CRIT", high: "HIGH", medium: "MED", low: "LOW" }[summary.severity]}
        </span>
      }
      title={summary.shortId}
      subtitle={summary.projectName}
      action={<StatusPill stage={incident?.stage ?? summary.stage} />}
    >
      <div className="flex h-full flex-col p-4">
        <Link
          href={`/incidents/${summary.id}`}
          className="line-clamp-1 text-[14px] text-foreground hover:text-mint"
        >
          {summary.title}
        </Link>
        <div className="mt-3 flex-1">
          {!incident ? (
            <Skeleton className="h-[200px]" />
          ) : diff ? (
            <CodePanel
              files={filesFromDiff(diff)}
              height={180}
              showModes={false}
              showTree={false}
            />
          ) : (
            <div className="border border-border bg-surface">
              <div className="flex h-9 items-center justify-between border-b border-border px-3 text-xs text-muted-foreground">
                <span>
                  {incident.analysis?.status === "completed" ? "Root cause" : "Latest stack trace"}
                </span>
                {incident.stage === "analyzing" && (
                  <span className="inline-flex items-center gap-1.5 text-warning">
                    <CircleNotchIcon className="size-3 animate-spin" /> reading code
                  </span>
                )}
              </div>
              {incident.analysis?.status === "completed" && incident.analysis.summary ? (
                <p className="p-3 text-[13px] leading-relaxed text-muted-foreground">
                  {incident.analysis.summary}
                </p>
              ) : (
                <pre className="max-h-[180px] overflow-hidden p-3 font-mono text-[12px] leading-[1.7]">
                  {(stack ?? summary.message)
                    .split("\n")
                    .slice(0, 7)
                    .map((l, i) => (
                      <div key={i} className={i === 0 ? "text-destructive" : undefined}>
                        {i === 0 ? l : <HighlightedLine text={l} />}
                      </div>
                    ))}
                </pre>
              )}
            </div>
          )}
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-faint">
          <span>
            {compactNumber(summary.occurrences)} events · last seen {timeAgo(summary.lastSeenAt)}
          </span>
          <Link
            href={`/incidents/${summary.id}`}
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            Open <ArrowRightIcon className="size-3" />
          </Link>
        </div>
      </div>
    </Panel>
  );
}

/* ── Incoming signals ───────────────────────────────────────────────────── */

export function SignalsPanel({ stats }: { stats?: OverviewStatsDTO }) {
  return (
    <Panel
      icon={<BroadcastIcon className="size-4" />}
      title="Signals"
      subtitle="Latest events"
      action={
        <span className="inline-flex h-6 items-center gap-1.5 border border-mint/30 bg-mint/10 px-2 text-[11.5px] text-mint">
          <span className="size-1.5 animate-pulse rounded-full bg-mint" /> listening
        </span>
      }
    >
      <div className="space-y-2.5 p-4">
        {!stats ? (
          <Skeleton className="h-40" />
        ) : stats.signals.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No events yet. Send a test error from a project.
          </p>
        ) : (
          stats.signals.slice(0, 4).map((s) => (
            <Link
              key={s.id}
              href={`/incidents/${s.incidentId}`}
              className="block border border-border bg-surface p-3.5 transition-colors hover:border-border-strong"
            >
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="size-2.5" style={{ backgroundColor: SOURCE_COLORS[s.source] }} />
                <span className="text-foreground/80">{s.source}</span>
                <span className="text-faint">
                  · {s.environment ?? "unknown"} · {s.projectName}
                </span>
                <span className="ml-auto font-mono text-[11px] text-faint">
                  {timeAgo(s.occurredAt)}
                </span>
              </div>
              <div className="mt-2 line-clamp-1 text-[13.5px] text-foreground">
                <span className="font-mono text-xs text-faint">{s.shortId} </span>
                {s.message}
              </div>
              {s.culprit && (
                <div className="mt-2 truncate border-l-2 border-destructive/60 pl-3 font-mono text-[12px] text-muted-foreground">
                  {s.culprit}
                </div>
              )}
            </Link>
          ))
        )}
      </div>
    </Panel>
  );
}

/* ── Week timeline ──────────────────────────────────────────────────────── */

const KIND = {
  opened: { bar: "bg-destructive", label: "opened" },
  pr: { bar: "bg-info", label: "PR opened" },
  merged: { bar: "bg-mint", label: "merged" },
} as const;

export function WeekTimeline({ stats }: { stats?: OverviewStatsDTO }) {
  const today = startOfDay(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <Panel
      icon={<CalendarBlankIcon className="size-4" />}
      title="This week"
      subtitle="Pipeline milestones"
    >
      {!stats ? (
        <Skeleton className="m-4 h-56" />
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-7">
            {days.map((d) => {
              const isToday = isSameDay(d, today);
              const items = stats.timeline.filter((t) => isSameDay(new Date(t.at), d));
              return (
                <div
                  key={d.toISOString()}
                  className={cn(
                    "min-h-[180px] border-r border-border last:border-r-0",
                    isToday && "bg-mint/[0.04]",
                  )}
                >
                  <div
                    className={cn(
                      "flex items-baseline gap-1.5 border-b border-border px-3 py-2.5 text-[13px]",
                      isToday ? "text-mint" : "text-muted-foreground",
                    )}
                  >
                    <span>{format(d, "EEEEE")}</span>
                    <span className="font-mono">{format(d, "dd")}</span>
                  </div>
                  <div className="space-y-1.5 p-2">
                    {items.slice(0, 5).map((t) => (
                      <Link
                        key={`${t.incidentId}-${t.kind}`}
                        href={`/incidents/${t.incidentId}`}
                        title={`${t.shortId} ${KIND[t.kind].label}: ${t.title}`}
                        className="flex items-stretch gap-2 border border-border bg-surface py-1.5 pr-2 text-xs transition-colors hover:border-border-strong"
                      >
                        <span className={cn("w-0.5 shrink-0", KIND[t.kind].bar)} />
                        <span className="min-w-0">
                          <span className="block font-mono text-[10.5px] text-faint">
                            {t.shortId}
                          </span>
                          <span className="block truncate text-foreground/90">
                            {KIND[t.kind].label}
                          </span>
                        </span>
                      </Link>
                    ))}
                    {items.length > 5 && (
                      <div className="px-1 text-[11px] text-faint">+{items.length - 5} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ── Project tiles ──────────────────────────────────────────────────────── */

export function ProjectTiles() {
  const projects = useProjects();
  return (
    <Panel
      icon={<FolderIcon className="size-4" />}
      title="Projects"
      subtitle={`${projects.data?.length ?? 0} connected`}
    >
      <div className="grid gap-2.5 p-4 sm:grid-cols-2">
        {projects.data?.slice(0, 5).map((p) => (
          <Link
            key={p.id}
            href={`/projects/${p.id}`}
            className="flex flex-col items-center justify-center gap-2 border border-border bg-surface px-3 py-5 text-center transition-colors hover:border-border-strong"
          >
            <span
              className={cn(
                "flex size-9 items-center justify-center font-mono text-sm font-semibold",
                p.openIncidents ? "bg-destructive/15 text-destructive" : "bg-mint/15 text-mint",
              )}
            >
              {p.name.slice(0, 2).toUpperCase()}
            </span>
            <span className="text-[13.5px] text-foreground">{p.name}</span>
            <span className="text-xs text-faint">
              {p.openIncidents ? `${p.openIncidents} open` : "healthy"}
            </span>
          </Link>
        ))}
        <Link
          href="/projects?new=1"
          className="flex flex-col items-center justify-center gap-2 border border-dashed border-border-strong px-3 py-5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <PlusIcon className="size-5" /> New project
        </Link>
      </div>
    </Panel>
  );
}
