"use client";

import {
  ANALYTICS_RANGES,
  type AnalyticsDTO,
  type AnalyticsKpiDTO,
  type AnalyticsRange,
} from "@hotfix/shared";
import { ChartBarIcon, DownloadSimpleIcon, FolderIcon, PlugsIcon } from "@phosphor-icons/react";
import { format, parseISO } from "date-fns";
import Link from "next/link";
import { useState } from "react";
import { DeltaPill, PixelChart, Ring, StripedBar } from "@/components/common/metrics";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { compactNumber, formatDuration, percent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAnalytics } from "../hooks/use-analytics";
import { Panel, SOURCE_COLORS } from "./control-room";

const SOURCE_LABELS = {
  vercel: "Vercel",
  sentry: "Sentry",
  cli: "CLI",
  docker: "Docker",
  http: "HTTP",
} as const;

const RANGE_LABEL: Record<AnalyticsRange, string> = {
  "24h": "24h",
  "7d": "7 days",
  "14d": "14 days",
  "30d": "30 days",
};

function fmtKpi(k: AnalyticsKpiDTO, v: number | null) {
  if (v == null) return "—";
  if (k.format === "percent") return percent(v);
  if (k.format === "minutes") return formatDuration(v);
  return compactNumber(v);
}

function KpiCards({ data, range }: { data?: AnalyticsDTO; range: AnalyticsRange }) {
  const kpis = data?.kpis.filter((k) => ["events", "incidents", "merged", "mttf"].includes(k.key));
  return (
    <div className="grid border border-border bg-card sm:grid-cols-2 xl:grid-cols-4">
      {(kpis ?? Array.from({ length: 4 }, () => null)).map((k, i) => (
        <div
          key={k?.key ?? i}
          className="border-b border-border p-5 last:border-b-0 sm:border-r xl:border-b-0 xl:last:border-r-0"
        >
          {k ? (
            <>
              <div className="text-[13px] text-muted-foreground">{k.label}</div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="heading-section text-[30px] text-foreground tabular-nums">
                  {fmtKpi(k, k.value)}
                </span>
                <DeltaPill value={k.value} previous={k.previous} lowerIsBetter={k.lowerIsBetter} />
              </div>
              <div className="mt-2 text-[13px] text-faint">
                from <span className="text-muted-foreground">{fmtKpi(k, k.previous)}</span> ·
                previous {RANGE_LABEL[range]}
              </div>
            </>
          ) : (
            <Skeleton className="h-[86px]" />
          )}
        </div>
      ))}
    </div>
  );
}

const METRICS = [
  { key: "events", label: "Error events" },
  { key: "incidents", label: "New incidents" },
  { key: "fixes", label: "Fixes" },
] as const;

function TrendPanel({ data, range }: { data?: AnalyticsDTO; range: AnalyticsRange }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]["key"]>("events");
  const labels =
    data?.buckets.map((b) =>
      format(parseISO(b.start), data.granularity === "hour" ? "HH:mm" : "MMM d"),
    ) ?? [];
  const totals = {
    events: data?.buckets.reduce((a, b) => a + b.events, 0) ?? 0,
    incidents: data?.buckets.reduce((a, b) => a + b.incidents, 0) ?? 0,
    fixes: data?.buckets.reduce((a, b) => a + b.prs + b.merged, 0) ?? 0,
  };
  const series = !data
    ? []
    : metric === "events"
      ? [
          {
            key: "events",
            label: "Events",
            color: "#ff6568",
            values: data.buckets.map((b) => b.events),
          },
        ]
      : metric === "incidents"
        ? [
            {
              key: "incidents",
              label: "Incidents",
              color: "#f5b544",
              values: data.buckets.map((b) => b.incidents),
            },
          ]
        : [
            {
              key: "merged",
              label: "Merged",
              color: "#3eeba3",
              values: data.buckets.map((b) => b.merged),
            },
            {
              key: "prs",
              label: "PRs opened",
              color: "#60a5fa",
              values: data.buckets.map((b) => b.prs),
            },
          ];

  function download() {
    if (!data) return;
    const rows = [
      "start,events,incidents,prs,merged",
      ...data.buckets.map((b) => `${b.start},${b.events},${b.incidents},${b.prs},${b.merged}`),
    ];
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: `hotfix-${range}.csv`,
    });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="border border-border bg-card">
      <div className="grid border-b border-border sm:grid-cols-3">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            className={cn(
              "relative border-b border-border px-5 py-4 text-left transition-colors last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0",
              metric === m.key ? "bg-card" : "bg-surface hover:bg-muted/40",
            )}
          >
            <div className="text-[13px] text-muted-foreground">{m.label}</div>
            <div className="heading-section mt-2 text-[26px] text-foreground tabular-nums">
              {data ? compactNumber(totals[m.key]) : "—"}
            </div>
            {metric === m.key && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-mint" />}
          </button>
        ))}
      </div>
      <div className="p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-4 text-[13px] text-muted-foreground">
            {series.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-2">
                <span className="size-2.5" style={{ backgroundColor: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={download} disabled={!data}>
            <DownloadSimpleIcon /> Download CSV
          </Button>
        </div>
        {data ? (
          <PixelChart series={series} labels={labels} rows={range === "30d" ? 10 : 12} />
        ) : (
          <Skeleton className="h-[260px]" />
        )}
      </div>
    </section>
  );
}

function SourcesPanel({ data }: { data?: AnalyticsDTO }) {
  return (
    <Panel icon={<PlugsIcon className="size-4" />} title="Where errors come from">
      <div className="space-y-5 p-5">
        {!data ? (
          <Skeleton className="h-40" />
        ) : data.sources.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No events in this range.</p>
        ) : (
          data.sources.map((s) => (
            <div key={s.source}>
              <div className="mb-2 flex items-center justify-between text-[13.5px]">
                <span className="text-foreground">{SOURCE_LABELS[s.source]}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {compactNumber(s.count)} · {percent(s.pct)}
                </span>
              </div>
              <StripedBar value={s.pct} color={SOURCE_COLORS[s.source]} />
            </div>
          ))
        )}
      </div>
    </Panel>
  );
}

function ProjectsTable({ data }: { data?: AnalyticsDTO }) {
  return (
    <Panel icon={<FolderIcon className="size-4" />} title="Projects" subtitle="Fix rate">
      <div className="p-4">
        {!data ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="overflow-x-auto border border-border">
            <table className="w-full min-w-[420px] text-left text-[13px]">
              <thead className="bg-surface text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-normal">Project</th>
                  <th className="border-l border-border px-3 py-2.5 font-normal">Events</th>
                  <th className="border-l border-border px-3 py-2.5 font-normal">Open</th>
                  <th className="border-l border-border px-3 py-2.5 font-normal">Fix rate</th>
                </tr>
              </thead>
              <tbody>
                {data.projects.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-3 py-3">
                      <Link href={`/projects/${p.id}`} className="hover:text-mint">
                        {p.name}
                      </Link>
                    </td>
                    <td className="border-l border-border px-3 py-3 font-mono tabular-nums">
                      {compactNumber(p.events)}
                    </td>
                    <td
                      className={cn(
                        "border-l border-border px-3 py-3 font-mono tabular-nums",
                        p.open > 0 && "text-destructive",
                      )}
                    >
                      {p.open}
                    </td>
                    <td className="border-l border-border px-3 py-3">
                      <span className="flex items-center justify-between gap-2 font-mono tabular-nums">
                        {percent(p.fixRate)}
                        <Ring value={p.fixRate} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}

export function AnalyticsView() {
  const [range, setRange] = useState<AnalyticsRange>("7d");
  const { data, isFetching } = useAnalytics(range);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <ChartBarIcon className="size-4" />
          Compared with the previous {RANGE_LABEL[range]}
          {isFetching && <span className="size-1.5 animate-pulse rounded-full bg-mint" />}
        </div>
        <div className="flex border border-border">
          {ANALYTICS_RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={cn(
                "h-8 px-3.5 text-[13px] transition-colors",
                r === range
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <KpiCards data={data} range={range} />
      <TrendPanel data={data} range={range} />
      <div className="grid gap-6 lg:grid-cols-2">
        <SourcesPanel data={data} />
        <ProjectsTable data={data} />
      </div>
    </div>
  );
}
