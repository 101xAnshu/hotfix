"use client";

import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useSettings, useUpdateSandbox } from "../hooks/use-settings";
import { SettingsCard } from "./settings-card";

/** Optional: run a project's own checks in an E2B micro-VM when its repo has no CI. */
export function SandboxSettings() {
  const { data } = useSettings();
  const update = useUpdateSandbox();
  const [key, setKey] = useState("");
  const sandbox = data?.sandbox;

  return (
    <SettingsCard
      title="Sandbox checks (optional)"
      description="For repos without CI. Hotfix runs the check commands you set in each project inside a throwaway E2B micro-VM, with your own E2B key. No Hotfix secrets go in, the network is cut after install, and the VM is destroyed afterwards."
      badge={sandbox?.hasApiKey ? "E2B connected" : "Off"}
      ok={!!sandbox?.hasApiKey}
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate(key.trim(), { onSuccess: () => setKey("") });
        }}
      >
        <Field>
          <FieldLabel htmlFor="e2b-key">E2B API key</FieldLabel>
          <Input
            id="e2b-key"
            type="password"
            autoComplete="off"
            className="font-mono"
            placeholder={
              sandbox?.hasApiKey ? `${sandbox.apiKeyPreview} (saved, type to replace)` : "e2b_…"
            }
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <FieldDescription>
            Repos with CI don't need this: Hotfix waits for your CI on every PR.{" "}
            <a
              href="https://e2b.dev/dashboard?tab=keys"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-mint hover:underline"
            >
              Get a key <ArrowSquareOutIcon className="size-3" />
            </a>
          </FieldDescription>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!key.trim() || update.isPending}>
            {update.isPending && <Spinner />} Save key
          </Button>
          {sandbox?.hasApiKey && (
            <Button
              type="button"
              variant="ghost"
              disabled={update.isPending}
              onClick={() => update.mutate("")}
            >
              Remove
            </Button>
          )}
        </div>
      </form>
    </SettingsCard>
  );
}
