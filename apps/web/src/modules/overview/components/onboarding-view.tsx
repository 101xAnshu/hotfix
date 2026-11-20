"use client";

import { ArrowRightIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { CreateProjectDialog } from "@/modules/projects/components/create-project-dialog";
import { useProjects } from "@/modules/projects/hooks/use-projects";
import { GithubSettings } from "@/modules/settings/components/github-settings";
import { LlmSettings } from "@/modules/settings/components/llm-settings";
import { SetupChecklist, useSetupSteps } from "./setup-checklist";

export function OnboardingView() {
  const projects = useProjects();
  const [creating, setCreating] = useState(false);
  const first = projects.data?.[0];
  const setup = useSetupSteps();
  const complete = !setup.loading && setup.done === setup.steps.length;

  return (
    <>
      <PageHeader
        title={complete ? "Hotfix is on call" : "Let's get Hotfix on call"}
        description={
          complete
            ? "Everything is connected. New errors get diagnosed, and fixed where it's safe, as they come in."
            : "Three things and you're done: a model key, GitHub access, and a project to watch."
        }
        actions={
          complete ? (
            <Button asChild size="sm">
              <Link href="/overview">
                Go to overview <ArrowRightIcon data-icon="inline-end" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="ghost" size="sm">
              <Link href="/overview">Skip for now</Link>
            </Button>
          )
        }
      />
      <PageBody>
        <div className="grid max-w-[880px] gap-6">
          <SetupChecklist force />
          <LlmSettings />
          <GithubSettings />
          <section className="flex flex-col gap-4 surface-card p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[16px] font-medium tracking-tight">
                {first ? `Project “${first.name}” is ready` : "Create your first project"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {first
                  ? "Grab its ingest URLs and send a test error."
                  : "Link the repository Hotfix should watch and fix."}
              </p>
            </div>
            {first ? (
              <Button asChild variant={complete ? "outline" : "default"}>
                <Link href={`/projects/${first.id}?tab=connect`}>
                  Connect a source <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
            ) : (
              <CreateProjectDialog open={creating} onOpenChange={setCreating} />
            )}
          </section>
        </div>
      </PageBody>
    </>
  );
}
