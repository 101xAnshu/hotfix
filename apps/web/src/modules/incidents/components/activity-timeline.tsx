import type { ActivityDTO, ActivityType } from "@hotfix/shared";
import { plainDashes } from "@hotfix/shared";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE: Partial<Record<ActivityType, string>> = {
  "incident.created": "bg-destructive",
  "incident.regressed": "bg-warning",
  "analysis.failed": "bg-destructive",
  "analysis.completed": "bg-info",
  "fix.ready": "bg-mint",
  "pr.opened": "bg-mint",
  "pr.merged": "bg-mint",
  "pr.merge_blocked": "bg-warning",
  "pr.failed": "bg-destructive",
  "incident.resolved": "bg-mint",
  "notification.failed": "bg-warning",
};

export function ActivityTimeline({ activity }: { activity: ActivityDTO[] }) {
  if (activity.length === 0)
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;
  return (
    <ol className="relative space-y-4 before:absolute before:top-1 before:bottom-1 before:left-[3px] before:w-px before:bg-white/[0.06]">
      {activity.map((a) => (
        <li key={a.id} className="relative pl-5">
          <span
            className={cn(
              "absolute top-1.5 left-0 size-[7px] rounded-full ring-2 ring-card",
              TONE[a.type] ?? "bg-border-strong",
            )}
          />
          <p className="text-[13px] leading-snug text-foreground/90">{plainDashes(a.message)}</p>
          <p className="t-12 mt-0.5 text-faint">
            {timeAgo(a.createdAt)}
            {a.actor && ` · ${a.actor}`}
          </p>
        </li>
      ))}
    </ol>
  );
}
