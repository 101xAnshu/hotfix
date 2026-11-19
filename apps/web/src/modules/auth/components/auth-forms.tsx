"use client";

import { GithubLogoIcon } from "@phosphor-icons/react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api-client";
import { useAuthConfig, useCreateGithubApp, useGithubSignIn } from "../hooks/use-auth";

const PRESS =
  "h-11 w-full border-0 shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),3px_3px_0_0_#0c0c0e] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),1px_1px_0_0_#0c0c0e]";

function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h1 className="text-[24px] leading-tight font-medium tracking-[-0.03em]">{title}</h1>
      <p className="mt-1.5 text-[14px] text-pretty text-muted-foreground">{subtitle}</p>
    </div>
  );
}

/** Readable text for the `?error=` codes Better Auth and the setup flow redirect with. */
function readableError(code: string): string {
  if (/sign-?ups? are closed|signup_disabled|unable_to_create_user|forbidden/i.test(code))
    return "Sign-ups are closed on this Hotfix instance. Ask its owner to let you in.";
  if (/access_denied/i.test(code)) return "GitHub sign-in was cancelled.";
  return code.replace(/_/g, " ");
}

export function LoginForm() {
  const params = useSearchParams();
  const config = useAuthConfig();
  const error = params.get("github_error") ?? params.get("error");

  if (config.isPending)
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  if (config.data && !config.data.githubReady) return <SetupGithub error={error} />;

  return (
    <GithubSignIn
      next={params.get("next")}
      justSetUp={params.get("github") === "ready"}
      error={error}
    />
  );
}

function GithubSignIn({
  next,
  justSetUp,
  error,
}: {
  next: string | null;
  justSetUp: boolean;
  error: string | null;
}) {
  const signIn = useGithubSignIn(next);
  return (
    <>
      <Heading
        title={justSetUp ? "One more step" : "Sign in"}
        subtitle={
          justSetUp
            ? "Your GitHub App is ready. Sign in with GitHub to become this instance's owner."
            : "Hotfix uses your GitHub account. No passwords."
        }
      />
      <div className="mt-7 grid gap-4">
        {(error || signIn.isError) && (
          <Alert variant="destructive">
            <AlertDescription>
              {signIn.isError ? errorMessage(signIn.error) : readableError(error ?? "")}
            </AlertDescription>
          </Alert>
        )}
        <Button
          type="button"
          className={PRESS}
          disabled={signIn.isPending}
          onClick={() => signIn.mutate()}
        >
          {signIn.isPending ? <Spinner /> : <GithubLogoIcon weight="fill" />} Continue with GitHub
        </Button>
        <p className="text-center text-[12.5px] text-muted-foreground">
          Hotfix only gets access to the repositories you install it on.
        </p>
      </div>
    </>
  );
}

function SetupGithub({ error }: { error: string | null }) {
  const create = useCreateGithubApp();
  const [org, setOrg] = useState("");
  return (
    <>
      <Heading
        title="Set up Hotfix"
        subtitle="Create a GitHub App for this instance. It signs you in and lets Hotfix open pull requests on the repositories you pick."
      />
      <form
        className="mt-7"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate(org.trim());
        }}
      >
        <FieldGroup>
          {(error || create.isError) && (
            <Alert variant="destructive">
              <AlertDescription>
                {create.isError ? errorMessage(create.error) : readableError(error ?? "")}
              </AlertDescription>
            </Alert>
          )}
          <Field>
            <FieldLabel htmlFor="org">GitHub organization (optional)</FieldLabel>
            <Input
              id="org"
              className="h-11"
              placeholder="Leave empty to create it on your account"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
            />
            <FieldDescription>
              GitHub opens a confirmation page. Keep or change the name, then click Create.
            </FieldDescription>
          </Field>
          <Button type="submit" className={PRESS} disabled={create.isPending}>
            {create.isPending ? <Spinner /> : <GithubLogoIcon weight="fill" />} Create GitHub App
          </Button>
        </FieldGroup>
      </form>
    </>
  );
}
