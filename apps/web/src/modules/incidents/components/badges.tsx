import type { IncidentStage, IncidentStatus, Severity } from "@hotfix/shared";
import { cn } from "@/lib/utils";

const NEUTRAL = "bg-white/[0.06] text-muted-foreground";
const AMBER = "bg-warning/12 text-warning";
const BLUE = "bg-info/12 text-info";
const MINT = "bg-mint/12 text-mint";
const RED = "bg-destructive/12 text-destructive";

const STAGE: Record<IncidentStage, { label: string; className: string; live?: boolean }> = {
  queued: { label: "Queued", className: NEUTRAL, live: true },
  analyzing: { label: "Analyzing", className: AMBER, live: true },
  diagnosed: { label: "Diagnosed", className: BLUE },
  fixing: { label: "Opening PR", className: MINT, live: true },
  fix_ready: { label: "Patch ready", className: MINT },
  reproducing: { label: "Reproducing", className: AMBER, live: true },
  pr_open: { label: "PR open", className: MINT },
  merged: { label: "Fix merged, recovery unconfirmed", className: AMBER },
  recovered: { label: "Recovery confirmed", className: MINT },
  failed: { label: "Needs you", className: RED },
  needs_human: { label: "CI failed", className: RED },
  idle: { label: "New", className: NEUTRAL },
};

const base =
  "inline-flex h-[22px] items-center gap-1.5 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap";

export function StageBadge({ stage, className }: { stage: IncidentStage; className?: string }) {
  const s = STAGE[stage];
  return (
    <span className={cn(base, s.className, className)}>
      {s.live && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
      <span className="cap-trim">{s.label}</span>
    </span>
  );
}

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  critical: { label: "Critical", className: RED },
  high: { label: "High", className: RED },
  medium: { label: "Medium", className: AMBER },
  low: { label: "Low", className: NEUTRAL },
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  const s = SEVERITY[severity];
  return (
    <span className={cn(base, s.className, className)}>
      <SeverityDot severity={severity} />
      <span className="cap-trim">{s.label}</span>
    </span>
  );
}

export function SeverityDot({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        severity === "critical" && "bg-destructive",
        severity === "high" && "bg-destructive/70",
        severity === "medium" && "bg-warning",
        severity === "low" && "bg-faint",
      )}
      title={`${severity} severity`}
      role="img"
      aria-label={`${severity} severity`}
    />
  );
}

const STATUS: Record<IncidentStatus, { label: string; className: string }> = {
  open: { label: "Open", className: NEUTRAL },
  resolved: { label: "Resolved", className: MINT },
  ignored: { label: "Ignored", className: "bg-white/[0.04] text-faint" },
};

export function StatusBadge({ status }: { status: IncidentStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn(base, s.className)}>
      <span className="cap-trim">{s.label}</span>
    </span>
  );
}
