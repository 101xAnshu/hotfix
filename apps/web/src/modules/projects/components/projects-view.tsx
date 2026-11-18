"use client";

import { FolderIcon, GitBranchIcon, GithubLogoIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useProjects } from "../hooks/use-projects";
import { CreateProjectDialog } from "./create-project-dialog";

export function ProjectsView() {
  const projects = useProjects();
  const params = useSearchParams();
  const router = useRouter();
  const isNew = params.get("new") === "1";
  const setNew = (open: boolean) => router.replace(open ? "/projects?new=1" : "/projects");

  return (
    <>
      <PageHeader
        title="Projects"
        description="Each project connects a deployed app's errors to the repository Hotfix should fix."
        actions={<CreateProjectDialog open={isNew} onOpenChange={setNew} />}
      />
      <PageBody>
        {projects.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        ) : !projects.data?.length ? (
          <Empty className="border border-dashed border-border py-20">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderIcon />
              </EmptyMedia>
              <EmptyTitle>No projects yet</EmptyTitle>
              <EmptyDescription>
                Create one to get ingest URLs for Vercel, Sentry, Docker or the CLI.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <CreateProjectDialog open={isNew} onOpenChange={setNew} />
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid border-t border-l border-border md:grid-cols-2 xl:grid-cols-3">
            {projects.data.map((p) => (
              <Link
                key={p.id}
                href={`/projects/${p.id}`}
                className="group border-r border-b border-border bg-card p-5 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[17px] font-medium tracking-tight group-hover:text-mint">
                      {p.name}
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 font-mono text-xs text-faint">
                      <GithubLogoIcon className="size-3.5" /> {p.repoOwner}/{p.repoName}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 border px-1.5 py-0.5 font-mono text-[10.5px] uppercase",
                      p.openIncidents
                        ? "border-destructive/50 text-destructive"
                        : "border-mint/40 text-mint",
                    )}
                  >
                    {p.openIncidents ? `${p.openIncidents} open` : "healthy"}
                  </span>
                </div>
                <div className="mt-8 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-faint">
                  <span className="flex items-center gap-1">
                    <GitBranchIcon className="size-3.5" /> {p.defaultBranch}
                  </span>
                  <span>
                    {p.autoOpenPr ? "auto PRs" : p.autoAnalyze ? "diagnose only" : "manual"}
                  </span>
                  <span>last event {timeAgo(p.lastEventAt)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </PageBody>
    </>
  );
}
