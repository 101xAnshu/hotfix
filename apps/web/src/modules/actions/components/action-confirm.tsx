"use client";

import { plainDashes } from "@hotfix/shared";
import { CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DiffViewer } from "@/components/common/diff-viewer";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api-client";
import { SeverityBadge, StageBadge } from "@/modules/incidents/components/badges";
import { useActionLink, useExecuteAction } from "../hooks/use-action";

const COPY = {
  merge: { verb: "Merge pull request", done: "Merged. The incident is resolved." },
  dismiss: { verb: "Dismiss patch", done: "Patch dismissed." },
  open_pr: {
    verb: "Open pull request",
    done: "Opening the pull request. Check back in a few seconds.",
  },
  resolve: { verb: "Mark resolved", done: "Incident resolved." },
} as const;

export function ActionConfirm() {
  const { token } = useParams<{ token: string }>();
  const link = useActionLink(token);
  const exec = useExecuteAction(token);
  const action = link.data;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-dots px-4 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <div className="w-full max-w-lg surface-raised rounded-xl bg-card p-6">
        {link.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-24" />
          </div>
        ) : link.isError || !action ? (
          <div className="flex items-start gap-3 text-sm">
            <WarningIcon className="mt-0.5 size-5 shrink-0 text-warning" />
            <div>
              <div className="font-medium">This link can't be used</div>
              <p className="mt-1 text-muted-foreground">{errorMessage(link.error)}</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-faint">{action.incident.shortId}</span>
              <SeverityBadge severity={action.incident.severity} />
              <StageBadge stage={action.incident.stage} />
            </div>
            <h1 className="t-20 mt-3 font-medium">{plainDashes(action.incident.title)}</h1>
            <p className="mt-1 font-mono text-xs text-faint">
              {action.incident.projectName} · {action.incident.occurrences} events
            </p>
            {action.fix?.diff && action.action !== "resolve" && (
              <div className="mt-5 max-h-72 overflow-auto">
                <DiffViewer diff={action.fix.diff} />
              </div>
            )}
            {exec.isSuccess ? (
              <div className="mt-6 flex items-center gap-2 border border-mint/40 bg-mint/10 px-3 py-2.5 text-sm text-mint">
                <CheckCircleIcon className="size-4" /> {COPY[action.action].done}
              </div>
            ) : (
              <>
                {exec.isError && (
                  <p className="mt-5 text-sm text-destructive">{errorMessage(exec.error)}</p>
                )}
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button
                    onClick={() => exec.mutate()}
                    disabled={exec.isPending}
                    variant={action.action === "dismiss" ? "outline" : "default"}
                  >
                    {exec.isPending && <Spinner />} {COPY[action.action].verb}
                  </Button>
                  {action.fix?.prUrl && (
                    <Button asChild variant="ghost">
                      <a href={action.fix.prUrl} target="_blank" rel="noreferrer">
                        View PR #{action.fix.prNumber}
                      </a>
                    </Button>
                  )}
                </div>
              </>
            )}
            <div className="mt-6 border-t border-border pt-4 font-mono text-[11px] text-faint">
              Link expires {new Date(action.expiresAt).toLocaleDateString()} ·{" "}
              <Link href={`/incidents/${action.incident.id}`} className="hover:text-foreground">
                open in dashboard
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
