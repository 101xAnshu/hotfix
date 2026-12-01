"use client";

import { SignOutIcon } from "@phosphor-icons/react";
import { useSearchParams } from "next/navigation";
import { HeaderTabs, PageBody, PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { replaceUrl } from "@/lib/shallow-url";
import { useLogout, useMe } from "@/modules/auth/hooks/use-auth";
import { ChannelsSettings } from "./channels-settings";
import { GithubSettings } from "./github-settings";
import { LlmSettings } from "./llm-settings";
import { SandboxSettings } from "./sandbox-settings";
import { SettingsCard } from "./settings-card";

function AccountSettings() {
  const me = useMe();
  const logout = useLogout();
  return (
    <SettingsCard title="Account" description="Your profile on this Hotfix instance.">
      <dl className="grid max-w-lg grid-cols-[120px_1fr] gap-y-3 text-sm">
        <dt className="text-xs text-faint">Name</dt>
        <dd>{me.data?.name}</dd>
        <dt className="text-xs text-faint">Email</dt>
        <dd>{me.data?.email}</dd>
        <dt className="text-xs text-faint">Workspace</dt>
        <dd>{me.data?.workspaceName}</dd>
      </dl>
      <Button variant="outline" className="mt-6" onClick={() => logout.mutate()}>
        <SignOutIcon /> Sign out
      </Button>
    </SettingsCard>
  );
}

export function SettingsView() {
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab = raw === "github" || raw === "notifications" || raw === "account" ? raw : "ai";

  return (
    <>
      <PageHeader
        title="Settings"
        description="Keys, integrations and where Hotfix should reach you."
      >
        <HeaderTabs
          value={tab}
          onChange={(t) => replaceUrl(`/settings?tab=${t}`)}
          tabs={[
            { key: "ai", label: "AI provider" },
            { key: "github", label: "GitHub" },
            { key: "notifications", label: "Notifications" },
            { key: "account", label: "Account" },
          ]}
        />
      </PageHeader>
      <PageBody>
        {/* Forms read best at a measure, not stretched across a 1300px canvas. */}
        <div className="grid max-w-[880px] gap-6">
          {tab === "ai" && <LlmSettings />}
          {tab === "github" && (
            <>
              <GithubSettings />
              <SandboxSettings />
            </>
          )}
          {tab === "notifications" && <ChannelsSettings />}
          {tab === "account" && <AccountSettings />}
        </div>
      </PageBody>
    </>
  );
}
