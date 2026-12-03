"use client";

import type { IncidentDetailDTO } from "@hotfix/shared";
import {
  ArrowSquareOutIcon,
  BandaidsIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  TextAlignLeftIcon,
  XIcon,
} from "@phosphor-icons/react";
import { SectionHeading, Tag } from "@/components/app/primitives";
import { CodePanel, filesFromDiff } from "@/components/common/code-panel";
import { MarkdownText } from "@/components/common/markdown-text";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Toggle } from "@/components/ui/toggle";
import { useUiStore } from "@/stores/ui-store";
import {
  useDismissFix,
  useMergeFix,
  useOpenPullRequest,
  useSyncPullRequest,
} from "../hooks/use-incidents";
import { CiPanel } from "./ci-panel";
import { ReproductionPanel } from "./reproduction-panel";

export function FixCard({ incident }: { incident: IncidentDetailDTO }) {
  const fix = incident.fix;
  const wrap = useUiStore((s) => s.wrapCode);
  const toggleWrap = useUiStore((s) => s.toggleWrapCode);
  const openPr = useOpenPullRequest(incident.id);
  const merge = useMergeFix(incident.id);
  const sync = useSyncPullRequest(incident.id);
  const dismiss = useDismissFix(incident.id);

  if (!fix || fix.status === "dismissed") return null;
  const unverified = fix.reproduction !== null && fix.reproduction.status !== "reproduced";
  const ciPassed = fix.ciStatus === "passed";
  // With "Require passing CI before merge" off, a PR without CI results can still be merged.
  const canMerge =
    ciPassed ||
    (!incident.requireCi &&
      (fix.ciStatus === null || fix.ciStatus === "none" || fix.ciStatus === "unknown"));
  const mergeLabel = ciPassed ? "Merge PR" : "Merge without CI results";

  const busy =
    openPr.isPending ||
    sync.isPending ||
    merge.isPending ||
    dismiss.isPending ||
    incident.stage === "fixing";

  return (
    <section>
      <SectionHeading
        icon={<BandaidsIcon />}
        title="Proposed fix"
        meta={
          <span className="flex items-center gap-2">
            {fix.prNumber && <span>PR #{fix.prNumber}</span>}
            {unverified && fix.status !== "merged" && (
              <Tag tone="amber">Incident fix unverified</Tag>
            )}
            {fix.status === "merged" && fix.outcome === null && (
              <Tag tone="amber">
                {fix.deployedRelease
                  ? `Live in ${fix.deployedRelease.slice(0, 7)}, watching for recurrence`
                  : "Fix merged, recovery unconfirmed"}
              </Tag>
            )}
            {fix.outcome === "verified" && <Tag tone="mint">Recovery confirmed</Tag>}
            {fix.outcome === "recurred" && <Tag tone="red">Came back after the fix went live</Tag>}
            {fix.status === "closed" && <Tag>Closed</Tag>}
          </span>
        }
        actions={
          <>
            <Toggle
              size="sm"
              pressed={wrap}
              onPressedChange={toggleWrap}
              aria-label="Wrap lines"
              title="Wrap lines"
            >
              <TextAlignLeftIcon />
            </Toggle>
            {fix.prUrl && (
              <Button asChild variant="outline" size="sm">
                <a href={fix.prUrl} target="_blank" rel="noreferrer">
                  <ArrowSquareOutIcon /> View on GitHub
                </a>
              </Button>
            )}
            {(fix.status === "ready" || fix.status === "pr_open" || fix.status === "failed") && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm" disabled={busy}>
                    <XIcon /> Dismiss
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Dismiss this patch?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {fix.status === "pr_open"
                        ? `PR #${fix.prNumber} will be closed and its branch deleted. The diagnosis stays.`
                        : "The patch will be discarded. The diagnosis stays and you can re-analyze later."}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction onClick={() => dismiss.mutate(undefined)}>
                      Dismiss
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            {(fix.status === "ready" || fix.status === "failed") && (
              <Button size="sm" onClick={() => openPr.mutate(undefined)} disabled={busy}>
                {busy ? <Spinner /> : <GitPullRequestIcon />}{" "}
                {incident.stage === "fixing"
                  ? "Opening PR…"
                  : unverified
                    ? "Open PR (unverified)"
                    : "Open pull request"}
              </Button>
            )}
            {fix.status === "pr_open" &&
              (fix.ciStatus === "failed" || (fix.ciStatus === "unknown" && !canMerge)) && (
                <Button size="sm" disabled={busy} onClick={() => sync.mutate(undefined)}>
                  {fix.ciStatus === "unknown" ? "Check CI again" : "Sync pull request"}
                </Button>
              )}
            {fix.status === "pr_open" && fix.ciStatus === "pending" && (
              <Button size="sm" disabled>
                <Spinner /> Waiting for CI
              </Button>
            )}
            {fix.status === "pr_open" && canMerge && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="sm" disabled={busy}>
                    {merge.isPending ? <Spinner /> : <GitMergeIcon />} {mergeLabel}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Squash-merge PR #{fix.prNumber}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This merges into{" "}
                      <span className="font-mono">{incident.repo.defaultBranch}</span> on{" "}
                      <span className="font-mono">
                        {incident.repo.owner}/{incident.repo.name}
                      </span>
                      . The incident stays open until a release with the fix runs without the error.
                      Branch protection and required checks still apply.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => merge.mutate(undefined)}>
                      {ciPassed ? "Merge" : "Merge without CI results"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </>
        }
      />
      <div className="space-y-4 py-5">
        {fix.error && (
          <p className="rounded-lg bg-destructive/[0.08] px-3 py-2 text-sm text-destructive">
            {fix.error}
          </p>
        )}
        <ReproductionPanel fix={fix} />
        <CiPanel fix={fix} />
        {fix.explanation && <MarkdownText text={fix.explanation} />}
        {fix.diff && (
          <CodePanel
            key={fix.id}
            files={filesFromDiff(fix.diff)}
            defaultMode="diff"
            wrap={wrap}
            height={420}
          />
        )}
        {fix.branch && (
          <p className="font-mono text-[11px] text-faint">
            branch <span className="text-muted-foreground">{fix.branch}</span>
          </p>
        )}
      </div>
    </section>
  );
}
