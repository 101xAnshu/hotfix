import type { IncidentDetailDTO } from "@hotfix/shared";
import { CheckIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const STEPS = [
  "Caught",
  "Diagnosed",
  "Patched",
  "Reproduced",
  "PR opened",
  "CI",
  "Merged",
  "Recovered",
] as const;

function progress(incident: IncidentDetailDTO): {
  reached: number;
  active: number | null;
  failed: boolean;
} {
  const { stage, analysis, fix } = incident;
  let reached = 0;
  if (analysis?.status === "completed") reached = 1;
  if (fix && fix.status !== "dismissed") reached = 2;
  if (fix?.reproduction?.status === "reproduced") reached = 3;
  if (fix?.prNumber) reached = 4;
  // "none" = the repo has no CI; the step counts as passed (the fix card says "untested").
  if (
    fix?.prNumber &&
    (fix.ciStatus === null || fix.ciStatus === "passed" || fix.ciStatus === "none")
  )
    reached = 5;
  if (fix?.status === "merged") reached = 6;
  if (fix?.outcome === "verified") reached = 7;
  const active =
    stage === "queued" || stage === "analyzing"
      ? 1
      : stage === "reproducing"
        ? 3
        : stage === "fixing"
          ? 4
          : fix?.status === "pr_open" && fix.ciStatus === "pending"
            ? 5
            : fix?.status === "merged" && !fix.outcome
              ? 7
              : null;
  return { reached, active, failed: stage === "failed" || stage === "needs_human" };
}

/** Horizontal stepper under the incident header: filled dots for done, a ring for in-progress. */
export function PipelineSteps({
  incident,
  className,
}: {
  incident: IncidentDetailDTO;
  className?: string;
}) {
  const manual =
    incident.stage === "diagnosed" &&
    incident.analysis?.status === "completed" &&
    (!incident.fix ||
      (incident.fix.analysisId !== null && incident.fix.analysisId !== incident.analysis.id));
  const { reached, active, failed } = progress(manual ? { ...incident, fix: null } : incident);
  return (
    <ol
      aria-label="Fix progress"
      className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}
    >
      {STEPS.map((label, i) => {
        const done =
          i <= reached &&
          !(
            label === "Reproduced" &&
            incident.fix?.reproduction &&
            incident.fix.reproduction.status !== "reproduced"
          );
        const repro = incident.fix?.reproduction;
        const notReproduced =
          !manual && label === "Reproduced" && !!repro && repro.status !== "reproduced";
        const unknown =
          notReproduced ||
          (!manual &&
            label === "CI" &&
            incident.fix?.status === "pr_open" &&
            incident.fix.ciStatus === "unknown");
        const isActive = active === i;
        const isFailed = failed && i === reached + 1;
        const state =
          manual && i >= 2
            ? "not applicable"
            : done
              ? "done"
              : isActive
                ? "in progress"
                : isFailed
                  ? "failed"
                  : "pending";
        return (
          <li key={label} className="flex flex-auto items-center gap-1.5 last:flex-none">
            <span className="sr-only">
              {label}: {unknown ? "unknown" : state}
            </span>
            <span
              aria-hidden
              className={cn(
                "flex size-[18px] shrink-0 items-center justify-center rounded-full",
                done && "bg-mint text-primary-foreground",
                (unknown || isActive) && "bg-warning/15 ring-1 ring-warning/60 ring-inset",
                isFailed && "bg-destructive/15 ring-1 ring-destructive/60 ring-inset",
                !unknown && !done && !isActive && !isFailed && "bg-white/[0.06]",
              )}
            >
              {done && <CheckIcon className="size-2.5" weight="bold" />}
              {isActive && <span className="size-1.5 animate-pulse rounded-full bg-warning" />}
            </span>
            <span
              aria-hidden
              className={cn(
                "t-13 shrink-0 whitespace-nowrap",
                done
                  ? "text-foreground"
                  : unknown || isActive
                    ? "text-warning"
                    : isFailed
                      ? "text-destructive"
                      : "text-faint",
              )}
            >
              {manual && i === 2
                ? "Manual fix"
                : notReproduced
                  ? "Not reproduced"
                  : unknown
                    ? "CI unknown"
                    : label}
            </span>
            {i < STEPS.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "h-px min-w-1 flex-1 rounded-full",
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
