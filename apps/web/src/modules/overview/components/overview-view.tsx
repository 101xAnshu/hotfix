"use client";

import { ArrowRightIcon } from "@phosphor-icons/react";
import { format } from "date-fns";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HeaderTabs, PageBody, PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { useMe } from "@/modules/auth/hooks/use-auth";
import { useOverview } from "../hooks/use-overview";
import { AnalyticsView } from "./analytics-view";
import { OnCallCard, OverviewCard, SignalsCard, WorkingOnCard } from "./dashboard-cards";
import { SetupBanner } from "./setup-checklist";

function greeting(date: Date) {
  const h = date.getHours();
  if (h < 5) return "Good evening";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewView() {
  const me = useMe();
  const { data: stats } = useOverview();
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "analytics" ? "analytics" : "overview";
  const now = new Date();
  const first = me.data?.name.split(" ")[0];

  const summary = !stats
    ? "Checking on production…"
    : stats.openIncidents === 0
      ? "All quiet. Nothing is on fire."
      : stats.workingCount
        ? `${stats.openIncidents} open, Hotfix is working on ${stats.workingCount} right now.`
        : `${stats.openIncidents} open incident${stats.openIncidents === 1 ? "" : "s"}.`;

  return (
    <>
      <PageHeader
        title={first ? `${greeting(now)}, ${first}` : "Overview"}
        description={`${format(now, "EEEE, MMM d")} · ${summary}`}
        actions={
          <Button asChild variant="outline">
            <Link href="/incidents">
              Incidents <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        }
      >
        <HeaderTabs
          value={tab}
          onChange={(t) =>
            router.replace(t === "overview" ? "/overview" : "/overview?tab=analytics")
          }
          tabs={[
            { key: "overview", label: "Overview" },
            { key: "analytics", label: "Analytics" },
          ]}
        />
      </PageHeader>
      <PageBody className="space-y-4">
        <SetupBanner />
        {tab === "overview" ? (
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="grid min-w-0 gap-4">
              <OverviewCard />
              <WorkingOnCard stats={stats} />
            </div>
            <div className="grid min-w-0 gap-4">
              <OnCallCard stats={stats} />
              <SignalsCard stats={stats} />
            </div>
          </div>
        ) : (
          <AnalyticsView />
        )}
      </PageBody>
    </>
  );
}
