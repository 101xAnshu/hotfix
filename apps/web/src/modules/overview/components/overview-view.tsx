"use client";

import type { Severity } from "@hotfix/shared";
import { ArrowRightIcon, CheckCircleIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/hooks/use-auth";
import { IncidentListHeader, IncidentRow } from "@/modules/incidents/components/incident-row";
import { useOverview } from "../hooks/use-overview";
import { ActivityChart } from "./activity-chart";
import { SetupChecklist } from "./setup-checklist";
import { StatCards } from "./stat-cards";

const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];
const SEVERITY_COLOR: Record<Severity, string> = {
  critical: "bg-destructive",
  high: "bg-destructive/60",
  medium: "bg-warning",
  low: "bg-faint",
};

export function OverviewView() {
  const me = useMe();
  const { data: stats, isLoading } = useOverview();
  const totalOpen = stats ? SEVERITY_ORDER.reduce((n, s) => n + stats.bySeverity[s], 0) : 0;

  return (
    <>
      <PageHeader
        title={me.data ? `Hey ${me.data.name.split(" ")[0]}` : "Overview"}
        description={
          stats
            ? stats.openIncidents
              ? `${stats.openIncidents} open incident${stats.openIncidents === 1 ? "" : "s"} — Hotfix is on it.`
              : "All quiet. Nothing is on fire."
            : "Loading your production health…"
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/incidents">
              All incidents <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        }
      />
      <PageBody className="space-y-6">
        <SetupChecklist />
        <StatCards stats={stats} loading={isLoading} />
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <section className="border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                Last 14 days
              </h2>
              <div className="flex gap-4 font-mono text-[10.5px] uppercase text-faint">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 bg-chart-4" /> Events
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 bg-chart-1" /> PRs
                </span>
              </div>
            </div>
            <div className="p-4">
              {stats ? <ActivityChart series={stats.series} /> : <Skeleton className="h-[240px]" />}
            </div>
          </section>
          <section className="border border-border bg-card">
            <div className="border-b border-border px-5 py-3">
              <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                Open by severity
              </h2>
            </div>
            <div className="space-y-4 p-5">
              {SEVERITY_ORDER.map((s) => {
                const n = stats?.bySeverity[s] ?? 0;
                return (
                  <div key={s}>
                    <div className="mb-1.5 flex justify-between font-mono text-[11px] uppercase">
                      <span className="text-muted-foreground">{s}</span>
                      <span className="text-foreground">{n}</span>
                    </div>
                    <div className="h-1.5 bg-muted">
                      <div
                        className={cn("h-full transition-all", SEVERITY_COLOR[s])}
                        style={{ width: `${totalOpen ? (n / totalOpen) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
        <section className="border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              Recent incidents
            </h2>
            <Link
              href="/incidents"
              className="font-mono text-[11px] uppercase text-faint hover:text-foreground"
            >
              View all →
            </Link>
          </div>
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : stats?.recent.length ? (
            <>
              <IncidentListHeader />
              {stats.recent.map((i) => (
                <IncidentRow key={i.id} incident={i} />
              ))}
            </>
          ) : (
            <Empty className="py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CheckCircleIcon className="text-mint" />
                </EmptyMedia>
                <EmptyTitle>No incidents yet</EmptyTitle>
                <EmptyDescription>
                  When your app throws, it shows up here with a diagnosis attached.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </section>
      </PageBody>
    </>
  );
}
