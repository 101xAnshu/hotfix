"use client";

import { FolderIcon, GitBranchIcon, GithubLogoIcon, PlusIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Tag } from "@/components/app/primitives";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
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
import { replaceUrl } from "@/lib/shallow-url";
import { useProjects } from "../hooks/use-projects";
import { CreateProjectDialog } from "./create-project-dialog";

export function ProjectsView() {
  const projects = useProjects();
  const params = useSearchParams();
  const isNew = params.get("new") === "1";
  const setNew = (open: boolean) => replaceUrl(open ? "/projects?new=1" : "/projects");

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
          <Empty className="surface-card py-20">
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
              {/* Opens the header's dialog; a second dialog here would stack on top of it. */}
              <Button size="sm" onClick={() => setNew(true)}>
                <PlusIcon /> New project
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projects.data.map((p) => (
              <Link
                key={p.id}
                href={`/projects/${p.id}`}
                className="press surface-card group flex flex-col p-4 transition-[background-color,scale] hover:bg-[#19191b]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="t-14 truncate font-medium">{p.name}</h3>
                    <p className="t-12 mt-1 flex items-center gap-1.5 text-faint">
                      <GithubLogoIcon className="size-3.5" /> {p.repoOwner}/{p.repoName}
                    </p>
                  </div>
                  {p.openIncidents ? (
                    <Tag tone="red">{p.openIncidents} open</Tag>
                  ) : p.lastEventAt ? (
                    <Tag tone="mint">Healthy</Tag>
                  ) : (
                    // No events yet says nothing about health, so don't claim it.
                    <Tag>Waiting for events</Tag>
                  )}
                </div>
                <div className="t-12 mt-6 flex flex-wrap gap-x-3 gap-y-1 text-faint">
                  <span className="flex items-center gap-1">
                    <GitBranchIcon className="size-3.5" /> {p.defaultBranch}
                  </span>
                  <span>
                    {p.autoOpenPr ? "Auto PRs" : p.autoAnalyze ? "Diagnose only" : "Manual"}
                  </span>
                  <span>
                    {p.lastEventAt ? `Last event ${timeAgo(p.lastEventAt)}` : "No events yet"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </PageBody>
    </>
  );
}
