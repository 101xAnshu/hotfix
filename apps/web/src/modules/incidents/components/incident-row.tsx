import type { IncidentSummaryDTO } from "@hotfix/shared";
import { plainDashes } from "@hotfix/shared";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { Tag } from "@/components/app/primitives";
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
        "group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 border-b border-border/60 px-4 py-3 transition-colors duration-150 last:border-b-0 hover:bg-white/[0.025] md:grid-cols-[auto_1fr_120px_90px_110px]",
        // Fade the content, never the row: an opacity on the row also fades its divider.
        incident.status !== "open" && "*:opacity-55",
      )}
    >
      <SeverityDot severity={incident.severity} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {incident.kind !== "error" && (
            <Tag tone={incident.kind === "spike" ? "red" : "amber"} className="shrink-0">
              {incident.kind === "spike" ? "Spike" : "Slow"}
            </Tag>
          )}
          <span className="t-14 truncate font-medium text-foreground">
            {plainDashes(incident.title)}
          </span>
        </div>
        <div className="t-12 mt-0.5 flex min-w-0 items-center gap-1.5 text-faint">
          <span className="shrink-0 font-mono">{incident.shortId}</span>
          {showProject && <span className="shrink-0">· {incident.projectName}</span>}
          {incident.environment && <span className="shrink-0">· {incident.environment}</span>}
          {incident.culprit && <span className="truncate">· {incident.culprit}</span>}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 md:justify-start">
        <StageBadge stage={incident.stage} />
        {incident.prNumber && (
          <span className="t-12 hidden items-center gap-1 text-muted-foreground lg:inline-flex">
            <GitPullRequestIcon className="size-3.5" />#{incident.prNumber}
          </span>
        )}
      </div>
      <div className="t-13 hidden text-right text-muted-foreground tabular-nums md:block">
        {compactNumber(incident.occurrences)}
      </div>
      <div className="t-13 hidden text-right text-faint tabular-nums md:block">
        {timeAgo(incident.lastSeenAt)}
      </div>
    </Link>
  );
}

export function IncidentListHeader() {
  return (
    <div className="hidden grid-cols-[auto_1fr_120px_90px_110px] gap-x-4 border-b border-border/70 px-4 py-2.5 text-xs text-faint md:grid">
      <span className="w-2" />
      <span>Incident</span>
      <span>Stage</span>
      <span className="text-right">Events</span>
      <span className="text-right">Last seen</span>
    </div>
  );
}
