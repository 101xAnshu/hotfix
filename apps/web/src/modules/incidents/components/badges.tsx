import type { IncidentStage, IncidentStatus, Severity } from "@hotfix/shared";
import { cn } from "@/lib/utils";

const STAGE: Record<IncidentStage, { label: string; className: string; pulse?: boolean }> = {
  queued: { label: "Queued", className: "border-border-strong text-muted-foreground", pulse: true },
  analyzing: {
    label: "Analyzing",
    className: "border-warning/50 text-warning bg-warning/10",
    pulse: true,
  },
  diagnosed: { label: "Diagnosed", className: "border-info/50 text-info bg-info/10" },
  fixing: { label: "Opening PR", className: "border-mint/50 text-mint bg-mint/10", pulse: true },
  fix_ready: { label: "Patch ready", className: "border-mint/50 text-mint bg-mint/10" },
  pr_open: { label: "PR open", className: "border-mint/60 text-mint bg-mint/15" },
  merged: { label: "Merged", className: "border-mint text-primary-foreground bg-mint" },
  failed: {
    label: "Needs you",
    className: "border-destructive/50 text-destructive bg-destructive/10",
  },
  idle: { label: "New", className: "border-border-strong text-muted-foreground" },
};

const base =
  "inline-flex h-5 items-center gap-1.5 border px-1.5 font-mono text-[10.5px] uppercase tracking-wide whitespace-nowrap";

export function StageBadge({ stage, className }: { stage: IncidentStage; className?: string }) {
  const s = STAGE[stage];
  return (
    <span className={cn(base, s.className, className)}>
      {s.pulse && <span className="size-1.5 animate-pulse bg-current" />}
      {s.label}
    </span>
  );
}

const SEVERITY: Record<Severity, string> = {
  critical: "text-destructive border-destructive/60 bg-destructive/15",
  high: "text-destructive border-destructive/40",
  medium: "text-warning border-warning/40",
  low: "text-muted-foreground border-border-strong",
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  return <span className={cn(base, SEVERITY[severity], className)}>{severity}</span>;
}

export function SeverityDot({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0",
        severity === "critical" && "bg-destructive",
        severity === "high" && "bg-destructive/70",
        severity === "medium" && "bg-warning",
        severity === "low" && "bg-faint",
      )}
      title={severity}
    />
  );
}

const STATUS: Record<IncidentStatus, string> = {
  open: "text-foreground border-border-strong",
  resolved: "text-mint border-mint/40",
  ignored: "text-faint border-border",
};

export function StatusBadge({ status }: { status: IncidentStatus }) {
  return <span className={cn(base, STATUS[status])}>{status}</span>;
}
