"use client";

import { CheckCircleIcon, PlusIcon, WarningIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api-client";
import { useRepoCheck, useSettings } from "@/modules/settings/hooks/use-settings";
import { useCreateProject } from "../hooks/use-projects";

/** Accepts "owner/repo", "github.com/owner/repo" or a full clone URL. */
export function parseRepo(input: string): { owner: string; repo: string } | null {
  const m = /(?:github\.com[/:])?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(
    input.trim(),
  );
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}

export function CreateProjectDialog({
  open,
  onOpenChange,
  trigger = true,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: boolean;
}) {
  const router = useRouter();
  const create = useCreateProject();
  const check = useRepoCheck();
  const settings = useSettings();
  const [name, setName] = useState("");
  const [repo, setRepo] = useState("");
  const [branch, setBranch] = useState("main");
  const parsed = parseRepo(repo);

  function verify() {
    if (!parsed || !settings.data?.github.hasToken) return;
    check.mutate(parsed, {
      onSuccess: (r) => {
        setBranch(r.defaultBranch);
        if (!name) setName(parsed.repo);
      },
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed) return;
    create.mutate(
      {
        name: name || parsed.repo,
        repoOwner: parsed.owner,
        repoName: parsed.repo,
        defaultBranch: branch || "main",
      },
      {
        onSuccess: (project) => {
          onOpenChange?.(false);
          router.push(`/projects/${project.id}?tab=connect`);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && (
        <DialogTrigger asChild>
          <Button size="sm">
            <PlusIcon /> New project
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>
              A project links one deployed app to the GitHub repo Hotfix should fix.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-6">
            {create.isError && (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage(create.error)}</AlertDescription>
              </Alert>
            )}
            <Field>
              <FieldLabel htmlFor="repo">GitHub repository</FieldLabel>
              <Input
                id="repo"
                placeholder="acme/web or https://github.com/acme/web"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                onBlur={verify}
                autoFocus
              />
              <FieldDescription>
                {check.isPending ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Spinner className="size-3" /> Checking access…
                  </span>
                ) : check.isSuccess ? (
                  <span className="inline-flex items-center gap-1.5 text-mint">
                    <CheckCircleIcon /> Access OK
                    {check.data.canPush ? " · can open PRs" : " · read-only token (PRs will fail)"}
                  </span>
                ) : check.isError ? (
                  <span className="inline-flex items-center gap-1.5 text-warning">
                    <WarningIcon /> {errorMessage(check.error)}
                  </span>
                ) : !settings.data?.github.hasToken ? (
                  "Connect GitHub in Settings so Hotfix can read code and open PRs (you can do it later)."
                ) : repo && !parsed ? (
                  "Use the owner/repo format."
                ) : (
                  "We'll check the token can access it."
                )}
              </FieldDescription>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="name">Display name</FieldLabel>
                <Input
                  id="name"
                  placeholder={parsed?.repo ?? "acme-web"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="branch">Base branch</FieldLabel>
                <Input id="branch" value={branch} onChange={(e) => setBranch(e.target.value)} />
              </Field>
            </div>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={!parsed || create.isPending}>
              {create.isPending && <Spinner />} Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
