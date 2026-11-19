import type { IncidentDetailDTO } from "@hotfix/shared";
import { CheckIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const STEPS = ["Caught", "Diagnosed", "Patched", "PR opened", "CI", "Merged"] as const;

function progress(incident: IncidentDetailDTO): {
  reached: number;
  active: number | null;
  failed: boolean;
} {
  const { stage, analysis, fix } = incident;
  let reached = 0;
  if (analysis?.status === "completed") reached = 1;
  if (fix && fix.status !== "dismissed") reached = 2;
  if (fix?.prNumber) reached = 3;
  // "none" = the repo has no CI; the step counts as passed (the fix card says "untested").
  if (fix?.prNumber && fix.ciStatus !== "pending" && fix.ciStatus !== "failed") reached = 4;
  if (fix?.status === "merged") reached = 5;
  const active =
    stage === "queued" || stage === "analyzing"
      ? 1
      : stage === "fixing"
        ? 3
        : fix?.status === "pr_open" && fix.ciStatus === "pending"
          ? 4
          : null;
  return { reached, active, failed: stage === "failed" || stage === "needs_human" };
}

/** Quiet horizontal stepper: filled dots for done, a ring for in-progress. */
export function PipelineSteps({ incident }: { incident: IncidentDetailDTO }) {
  const { reached, active, failed } = progress(incident);
  return (
    <ol className="surface-card flex items-center gap-2 px-4 py-3" aria-label="Fix progress">
      {STEPS.map((label, i) => {
        const done = i <= reached;
        const isActive = active === i;
        const isFailed = failed && i === reached + 1;
        const state = done ? "done" : isActive ? "in progress" : isFailed ? "failed" : "pending";
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2 last:flex-none">
            <span className="sr-only">
              {label}: {state}
            </span>
            <span
              aria-hidden
              className={cn(
                "flex size-[18px] shrink-0 items-center justify-center rounded-full",
                done && "bg-mint text-primary-foreground",
                isActive && "bg-warning/15 ring-1 ring-warning/60 ring-inset",
                isFailed && "bg-destructive/15 ring-1 ring-destructive/60 ring-inset",
                !done && !isActive && !isFailed && "bg-white/[0.06]",
              )}
            >
              {done && <CheckIcon className="size-2.5" weight="bold" />}
              {isActive && <span className="size-1.5 animate-pulse rounded-full bg-warning" />}
            </span>
            <span
              aria-hidden
              className={cn(
                "t-12 hidden truncate sm:inline",
                done
                  ? "text-foreground"
                  : isActive
                    ? "text-warning"
                    : isFailed
                      ? "text-destructive"
                      : "text-faint",
              )}
            >
              {label}
            </span>
            {i < STEPS.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "h-px min-w-3 flex-1 rounded-full",
                  i < reached ? "bg-mint/50" : "bg-white/[0.08]",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
