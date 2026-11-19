"use client";

import { ArrowSquareOutIcon, GithubLogoIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useClearGithub, useSettings, useUpdateGithub } from "../hooks/use-settings";
import { SettingsCard } from "./settings-card";

const TOKEN_URL =
  "https://github.com/settings/personal-access-tokens/new?name=Hotfix&description=Hotfix%20reads%20code%20and%20opens%20fix%20PRs&contents=write&pull_requests=write&issues=write&metadata=read";

export function GithubSettings() {
  const { data } = useSettings();
  const update = useUpdateGithub();
  const clear = useClearGithub();
  const [token, setToken] = useState("");
  const gh = data?.github;

  return (
    <SettingsCard
      title="GitHub"
      description="A fine-grained personal access token lets Hotfix read the files in a stack trace and open pull requests."
      badge={gh?.hasToken ? `@${gh.login}` : "Not connected"}
      ok={gh?.hasToken}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate(token, { onSuccess: () => setToken("") });
        }}
      >
        <FieldGroup>
          <ol className="grid gap-1.5 text-sm sm:grid-cols-3">
            {[
              <>
                <a
                  href={TOKEN_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-mint hover:underline"
                >
                  Create a fine-grained token <ArrowSquareOutIcon className="size-3.5" />
                </a>{" "}
                (permissions are pre-filled).
              </>,
              <>Limit it to the repositories you want Hotfix to fix.</>,
              <>
                Permissions: <span className="font-mono text-xs">Contents</span>,{" "}
                <span className="font-mono text-xs">Pull requests</span> read & write.
              </>,
            ].map((step, i) => (
              <li
                key={i}
                className="flex gap-3 rounded-lg bg-white/[0.03] shadow-[0_0_0_1px_rgb(255_255_255/0.05)] p-4 text-muted-foreground"
              >
                <span className="font-mono text-xs text-faint">0{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <Field>
            <FieldLabel htmlFor="gh-token">Token</FieldLabel>
            <Input
              id="gh-token"
              type="password"
              autoComplete="off"
              className="font-mono"
              placeholder={
                gh?.tokenPreview ? `${gh.tokenPreview} (saved — paste to replace)` : "github_pat_…"
              }
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <FieldDescription>
              Hotfix only ever pushes to hotfix/* branches and never to your base branch.
            </FieldDescription>
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={!token || update.isPending}>
              {update.isPending ? <Spinner /> : <GithubLogoIcon />}{" "}
              {gh?.hasToken ? "Replace token" : "Connect"}
            </Button>
            {gh?.hasToken && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => clear.mutate()}
                disabled={clear.isPending}
              >
                Disconnect
              </Button>
            )}
          </div>
        </FieldGroup>
      </form>
    </SettingsCard>
  );
}
