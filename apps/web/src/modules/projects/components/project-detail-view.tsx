"use client";

import { GitBranchIcon, GithubLogoIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IncidentListHeader, IncidentRow } from "@/modules/incidents/components/incident-row";
import { useIncidents } from "@/modules/incidents/hooks/use-incidents";
import { useProject } from "../hooks/use-projects";
import { IngestSetup } from "./ingest-setup";
import { ProjectSettingsForm } from "./project-settings-form";

function ProjectIncidents({ projectId }: { projectId: string }) {
  const query = useIncidents({ projectId });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  if (query.isLoading) return <Skeleton className="h-40" />;
  if (!items.length) {
    return (
      <Empty className="border border-dashed border-border py-14">
        <EmptyHeader>
          <EmptyTitle>No incidents for this project</EmptyTitle>
          <EmptyDescription>
            Connect a source in the “Connect” tab or send a test error.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="surface-card">
      <IncidentListHeader />
      {items.map((i) => (
        <IncidentRow key={i.id} incident={i} showProject={false} />
      ))}
    </div>
  );
}

export function ProjectDetailView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { data: project, isLoading } = useProject(id);
  const tab = params.get("tab") ?? "incidents";

  if (isLoading) return <Skeleton className="m-6 h-64" />;
  if (!project) {
    return (
      <Empty className="py-24">
        <EmptyHeader>
          <EmptyTitle>Project not found</EmptyTitle>
          <EmptyDescription>
            <Link href="/projects" className="text-mint">
              Back to projects
            </Link>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <PageHeader
        title={project.name}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
            <a
              href={`https://github.com/${project.repoOwner}/${project.repoName}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-foreground"
            >
              <GithubLogoIcon /> {project.repoOwner}/{project.repoName}
            </a>
            <span className="inline-flex items-center gap-1.5">
              <GitBranchIcon /> {project.defaultBranch}
            </span>
            {project.pathPrefix && <span>root: {project.pathPrefix}</span>}
          </span>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={`/projects/${project.id}?tab=connect`}>Connect a source</Link>
          </Button>
        }
      />
      <PageBody>
        {!project.githubConnected && (
          <Alert className="mb-6">
            <AlertDescription>
              Hotfix can't reach this repository yet. Install the GitHub App on it, then save the
              project settings to reconnect.
            </AlertDescription>
          </Alert>
        )}
        <Tabs value={tab} onValueChange={(t) => router.replace(`/projects/${project.id}?tab=${t}`)}>
          <TabsList variant="line" className="mb-6">
            <TabsTrigger value="incidents">Incidents ({project.openIncidents} open)</TabsTrigger>
            <TabsTrigger value="connect">Connect</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="incidents">
            <ProjectIncidents projectId={project.id} />
          </TabsContent>
          <TabsContent value="connect">
            <IngestSetup project={project} />
          </TabsContent>
          <TabsContent value="settings">
            <ProjectSettingsForm key={project.id} project={project} />
          </TabsContent>
        </Tabs>
      </PageBody>
    </>
  );
}
