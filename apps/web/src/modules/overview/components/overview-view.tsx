"use client";

import { ArrowRightIcon, CheckCircleIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { useMe } from "@/modules/auth/hooks/use-auth";
import { useOverview } from "../hooks/use-overview";
import { AnalyticsView } from "./analytics-view";
import { InFlightCard, ProjectTiles, SignalsPanel, StatStrip, WeekTimeline } from "./control-room";
import { SetupChecklist } from "./setup-checklist";

const TABS = [
  { key: "control", label: "Control room" },
  { key: "analytics", label: "Analytics" },
] as const;

function ControlRoom() {
  const { data: stats } = useOverview();
  return (
    <div className="space-y-6">
      <StatStrip stats={stats} />
      {stats && stats.inFlight.length === 0 ? (
        <Empty className="border border-dashed border-border py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircleIcon className="text-mint" />
            </EmptyMedia>
            <EmptyTitle>Nothing in the pipeline</EmptyTitle>
            <EmptyDescription>
              When something breaks, Hotfix's work shows up here live.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {stats?.inFlight.map((i) => (
            <InFlightCard key={i.id} summary={i} />
          ))}
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <WeekTimeline stats={stats} />
        <SignalsPanel stats={stats} />
      </div>
      <ProjectTiles />
    </div>
  );
}

export function OverviewView() {
  const me = useMe();
  const { data: stats } = useOverview();
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "analytics" ? "analytics" : "control";

  return (
    <>
      <div className="border-b border-border px-6 pt-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="heading-section text-[28px]">
                {me.data ? `Hey ${me.data.name.split(" ")[0]}` : "Overview"}
              </h1>
              {!!stats?.workingCount && (
                <span className="inline-flex h-6 items-center gap-1.5 border border-mint/30 bg-mint/10 px-2 text-[11.5px] text-mint">
                  <span className="size-1.5 animate-pulse rounded-full bg-mint" /> Live
                </span>
              )}
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {stats
                ? stats.openIncidents
                  ? `${stats.openIncidents} open incident${stats.openIncidents === 1 ? "" : "s"}. Hotfix is on it.`
                  : "All quiet. Nothing is on fire."
                : "Loading your production health…"}
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="mb-1 self-start sm:self-auto">
            <Link href="/incidents">
              All incidents <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        </div>
        <div className="mt-5 flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() =>
                router.replace(t.key === "control" ? "/overview" : "/overview?tab=analytics")
              }
              className={cn(
                "relative h-10 px-3 text-[13.5px] transition-colors",
                tab === t.key ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {tab === t.key && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-mint" />}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-6 px-6 py-6">
        <SetupChecklist />
        {tab === "control" ? <ControlRoom /> : <AnalyticsView />}
      </div>
    </>
  );
}
