import type { OverviewStatsDTO } from "@hotfix/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { compactNumber, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export function StatCards({ stats, loading }: { stats?: OverviewStatsDTO; loading: boolean }) {
  const cards = [
    {
      label: "Open incidents",
      value: stats ? String(stats.openIncidents) : "",
      tone: stats?.openIncidents ? "text-destructive" : "",
    },
    { label: "Events · 24h", value: stats ? compactNumber(stats.eventsLast24h) : "" },
    { label: "PRs opened · 7d", value: stats ? String(stats.prsOpened7d) : "", tone: "text-mint" },
    { label: "Merged · 7d", value: stats ? String(stats.prsMerged7d) : "" },
    { label: "Mean time to fix", value: stats ? formatDuration(stats.meanTimeToFixMinutes) : "" },
  ];
  return (
    <div className="grid grid-cols-2 border-t border-l border-border md:grid-cols-5">
      {cards.map((c) => (
        <div key={c.label} className="border-r border-b border-border p-5">
          <div className="font-mono text-[10.5px] uppercase tracking-wide text-faint">
            {c.label}
          </div>
          {loading ? (
            <Skeleton className="mt-3 h-8 w-16" />
          ) : (
            <div className={cn("heading-section mt-2 text-[34px] text-foreground", c.tone)}>
              {c.value}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
