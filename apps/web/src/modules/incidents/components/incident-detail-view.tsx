"use client";

import { plainDashes } from "@hotfix/shared";
import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  DotsThreeVerticalIcon,
  EyeSlashIcon,
  SpeakerSlashIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CopyButton } from "@/components/common/copy-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-client";
import { compactNumber, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useDeleteIncident,
  useIncident,
  useMuteRoute,
  useSetIncidentStatus,
} from "../hooks/use-incidents";
import { ActivityTimeline } from "./activity-timeline";
import { AgentHandoff } from "./agent-handoff";
import { SeverityBadge, StageBadge, StatusBadge } from "./badges";
import { EventPanels } from "./event-panels";
import { FixCard } from "./fix-card";
import { IncidentChat } from "./incident-chat";
import { PipelineSteps } from "./pipeline-steps";
import { RootCauseCard } from "./root-cause-card";
import { RouteMetricsCard } from "./route-metrics-card";

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <dt className="t-13 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="t-13 min-w-0 truncate text-right text-foreground tabular-nums">{children}</dd>
    </div>
  );
}

export function IncidentDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: incident, isLoading, error } = useIncident(id);
  const setStatus = useSetIncidentStatus(id);
  const mute = useMuteRoute(id);
  const del = useDeleteIncident();

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-10" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!incident) {
    return (
      <Empty className="py-24">
        <EmptyHeader>
          <EmptyTitle>
            {error instanceof ApiError && error.status === 404
              ? "Incident not found"
              : "Couldn't load incident"}
          </EmptyTitle>
          <EmptyDescription>
            <Link href="/incidents" className="text-mint">
              Back to incidents
            </Link>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const latest = incident.latestEvent;

  return (
    <>
      <div className="mx-auto w-full max-w-[1320px] px-6 pt-6 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="t-13 font-mono text-muted-foreground">{incident.shortId}</span>
          <SeverityBadge severity={incident.severity} />
          <StatusBadge status={incident.status} />
          <StageBadge stage={incident.stage} />
        </div>
        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-[24px] leading-[1.2] font-semibold tracking-[-0.022em] break-words">
              {plainDashes(incident.title)}
            </h1>
            <p
              className={cn(
                "mt-1.5 max-w-[80ch] text-pretty text-muted-foreground",
                // Error messages are code-ish; metric incidents describe themselves in prose.
                incident.kind === "error"
                  ? "font-mono text-[12.5px] break-words"
                  : "t-14 leading-relaxed",
              )}
            >
              {incident.errorType && (
                <span className="text-destructive">{incident.errorType}: </span>
              )}
              {incident.message.split("\n")[0]}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <AgentHandoff incident={incident} />
            {incident.status === "open" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStatus.mutate("resolved")}
                disabled={setStatus.isPending}
              >
                <CheckCircleIcon /> {incident.stage === "merged" ? "Close incident" : "Resolve"}
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStatus.mutate("open")}
                disabled={setStatus.isPending}
              >
                <ArrowCounterClockwiseIcon /> Reopen
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="More actions">
                  <DotsThreeVerticalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {incident.kind !== "error" && incident.route && incident.status !== "ignored" && (
                  <DropdownMenuItem onSelect={() => mute.mutate()}>
                    <SpeakerSlashIcon /> Mute this route
                  </DropdownMenuItem>
                )}
                {incident.status !== "ignored" && (
                  <DropdownMenuItem onSelect={() => setStatus.mutate("ignored")}>
                    <EyeSlashIcon /> Ignore future events
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() =>
                    del.mutate(incident.id, { onSuccess: () => router.push("/incidents") })
                  }
                >
                  <TrashIcon /> Delete incident
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-[1320px] gap-12 px-6 pt-8 pb-20 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-16">
          {incident.fingerprint.startsWith("sample:") && (
            <p className="text-sm text-muted-foreground">
              Sample error sent from Connect. This shows the pipeline and usually ends with a
              diagnosis and no pull request.
            </p>
          )}
          {incident.kind === "error" && <PipelineSteps incident={incident} />}
          <RouteMetricsCard incident={incident} />
          <RootCauseCard incident={incident} />
          <FixCard incident={incident} />
          <IncidentChat incident={incident} />
          {incident.kind === "error" && <EventPanels incident={incident} />}
        </div>
        <aside className="space-y-4">
          <section className="surface-card px-4 py-3">
            <h2 className="t-12 mb-1.5 font-medium text-faint">Details</h2>
            <dl>
              <DetailRow label="Project">
                <Link href={`/projects/${incident.projectId}`} className="hover:text-mint">
                  {incident.projectName}
                </Link>
              </DetailRow>
              <DetailRow label="Repo">
                {incident.repo.owner}/{incident.repo.name}
              </DetailRow>
              <DetailRow label="Events">{compactNumber(incident.occurrences)}</DetailRow>
              <DetailRow label="First seen">{timeAgo(incident.firstSeenAt)}</DetailRow>
              <DetailRow label="Last seen">{timeAgo(incident.lastSeenAt)}</DetailRow>
              <DetailRow label="Environment">
                {incident.environment ?? <span className="text-faint">Not set</span>}
              </DetailRow>
              <DetailRow label="Source">
                {latest?.source ?? <span className="text-faint">Unknown</span>}
              </DetailRow>
              {latest?.release && (
                <DetailRow label="Release">{latest.release.slice(0, 12)}</DetailRow>
              )}
              {incident.culprit && <DetailRow label="Culprit">{incident.culprit}</DetailRow>}
              <DetailRow label="Fingerprint">
                <span className="inline-flex items-center gap-1">
                  {incident.fingerprint}
                  <CopyButton
                    value={incident.fingerprint}
                    size="icon-xs"
                    label="Copy fingerprint"
                  />
                </span>
              </DetailRow>
            </dl>
          </section>
          {incident.related.length > 0 && (
            <section className="surface-card px-4 py-3">
              <h2 className="t-12 mb-1.5 font-medium text-faint">Same route, same time</h2>
              <ul className="space-y-1.5">
                {incident.related.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/incidents/${r.id}`}
                      className="group flex min-w-0 items-start gap-2 text-[13px]"
                    >
                      <span className="shrink-0 font-mono text-faint">{r.shortId}</span>
                      <span className="min-w-0 flex-1 break-words group-hover:text-mint">
                        {plainDashes(r.title)}
                      </span>
                      <StageBadge stage={r.stage} className="shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="surface-card">
            <h2 className="t-12 px-4 pt-3 font-medium text-faint">Activity</h2>
            <div className="max-h-[520px] overflow-y-auto px-4 pt-2 pb-4 scrollbar-thin">
              <ActivityTimeline activity={incident.activity} />
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
