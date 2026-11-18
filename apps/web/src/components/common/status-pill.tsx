import type { IncidentStage } from "@hotfix/shared";
import {
  CheckIcon,
  CircleNotchIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  MagnifyingGlassIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const PILL: Record<IncidentStage, { label: string; className: string; icon: React.ReactNode }> = {
  queued: {
    label: "queued",
    className: "border-border-strong text-muted-foreground",
    icon: <span className="size-1.5 animate-pulse rounded-full bg-current" />,
  },
  analyzing: {
    label: "analyzing…",
    className: "border-warning/40 bg-warning/10 text-warning",
    icon: <CircleNotchIcon className="size-3 animate-spin" />,
  },
  diagnosed: {
    label: "diagnosed",
    className: "border-info/40 bg-info/10 text-info",
    icon: <MagnifyingGlassIcon className="size-3" />,
  },
  fixing: {
    label: "opening PR…",
    className: "border-mint/40 bg-mint/10 text-mint",
    icon: <CircleNotchIcon className="size-3 animate-spin" />,
  },
  fix_ready: {
    label: "patch ready",
    className: "border-mint/40 bg-mint/10 text-mint",
    icon: <CheckIcon className="size-3" weight="bold" />,
  },
  pr_open: {
    label: "PR open",
    className: "border-mint/50 bg-mint/10 text-mint",
    icon: <GitPullRequestIcon className="size-3" />,
  },
  merged: {
    label: "merged",
    className: "border-mint bg-mint text-primary-foreground",
    icon: <GitMergeIcon className="size-3" />,
  },
  failed: {
    label: "needs you",
    className: "border-destructive/40 bg-destructive/10 text-destructive",
    icon: <WarningIcon className="size-3" />,
  },
  idle: {
    label: "new",
    className: "border-border-strong text-muted-foreground",
    icon: <span className="size-1.5 rounded-full bg-current" />,
  },
};

/** Live status chip for an incident's pipeline stage (spins while Hotfix is working). */
export function StatusPill({ stage, className }: { stage: IncidentStage; className?: string }) {
  const p = PILL[stage];
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 border px-2 text-[11.5px] font-medium whitespace-nowrap",
        p.className,
        className,
      )}
    >
      {p.icon}
      {p.label}
    </span>
  );
}
