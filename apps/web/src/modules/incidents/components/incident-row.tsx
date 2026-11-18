import type { IncidentSummaryDTO } from "@hotfix/shared";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { compactNumber, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SeverityDot, StageBadge } from "./badges";

export function IncidentRow({
  incident,
  showProject = true,
}: {
  incident: IncidentSummaryDTO;
  showProject?: boolean;
}) {
  return (
    <Link
      href={`/incidents/${incident.id}`}
      className={cn(
        "group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 border-b border-border px-4 py-3.5 transition-colors hover:bg-card md:grid-cols-[auto_1fr_120px_90px_110px]",
        incident.status !== "open" && "opacity-60",
      )}
    >
      <SeverityDot severity={incident.severity} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="shrink-0 font-mono text-[11px] text-faint">{incident.shortId}</span>
          <span className="truncate text-[14px] text-foreground group-hover:text-mint">
            {incident.title}
          </span>
        </div>
        <div className="mt-1 flex min-w-0 items-center gap-2 font-mono text-[11px] text-faint">
          {showProject && <span className="shrink-0">{incident.projectName}</span>}
          {incident.environment && <span className="shrink-0">· {incident.environment}</span>}
          {incident.culprit && <span className="truncate">· {incident.culprit}</span>}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 md:justify-start">
        <StageBadge stage={incident.stage} />
        {incident.prNumber && (
          <span className="hidden items-center gap-1 font-mono text-[11px] text-mint lg:inline-flex">
            <GitPullRequestIcon className="size-3.5" />#{incident.prNumber}
          </span>
        )}
      </div>
      <div className="hidden text-right font-mono text-[12px] text-muted-foreground md:block">
        {compactNumber(incident.occurrences)} <span className="text-faint">ev</span>
      </div>
      <div className="hidden text-right font-mono text-[11px] text-faint md:block">
        {timeAgo(incident.lastSeenAt)}
      </div>
    </Link>
  );
}

export function IncidentListHeader() {
  return (
    <div className="hidden grid-cols-[auto_1fr_120px_90px_110px] gap-x-4 border-b border-border bg-surface px-4 py-2 font-mono text-[10.5px] uppercase tracking-wide text-faint md:grid">
      <span className="w-2" />
      <span>Incident</span>
      <span>Stage</span>
      <span className="text-right">Events</span>
      <span className="text-right">Last seen</span>
    </div>
  );
}
