import type { IncidentDetailDTO } from "@hotfix/shared";
import { CheckIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const STEPS = ["Caught", "Diagnosed", "Patched", "PR opened", "Merged"] as const;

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
  if (fix?.status === "merged") reached = 4;
  const active = stage === "queued" || stage === "analyzing" ? 1 : stage === "fixing" ? 3 : null;
  return { reached, active, failed: stage === "failed" };
}

export function PipelineSteps({ incident }: { incident: IncidentDetailDTO }) {
  const { reached, active, failed } = progress(incident);
  return (
    <ol className="grid grid-cols-5 border border-border bg-surface">
      {STEPS.map((label, i) => {
        const done = i <= reached;
        const isActive = active === i;
        const isFailed = failed && i === reached + 1;
        return (
          <li
            key={label}
            className={cn(
              "relative flex items-center gap-2 border-r border-border px-3 py-2.5 font-mono text-[10.5px] uppercase tracking-wide last:border-r-0",
              done
                ? "text-mint"
                : isActive
                  ? "text-warning"
                  : isFailed
                    ? "text-destructive"
                    : "text-faint",
            )}
          >
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center border",
                done && "border-mint bg-mint text-primary-foreground",
                isActive && "animate-pulse border-warning",
                isFailed && "border-destructive",
                !done && !isActive && !isFailed && "border-border-strong",
              )}
            >
              {done && <CheckIcon className="size-2.5" weight="bold" />}
            </span>
            <span className="hidden truncate sm:inline">{label}</span>
            {done && i === reached && i < STEPS.length - 1 && (
              <span className="absolute inset-x-0 bottom-0 h-px bg-mint" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
