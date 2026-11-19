"use client";

import { SignOutIcon } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  const router = useRouter();
  const tab = params.get("tab") ?? "ai";

  return (
    <>
      <PageHeader
        title="Settings"
        description="Keys, integrations and where Hotfix should reach you."
      />
      <PageBody>
        <Tabs value={tab} onValueChange={(t) => router.replace(`/settings?tab=${t}`)}>
          <TabsList variant="line" className="mb-6">
            <TabsTrigger value="ai">AI provider</TabsTrigger>
            <TabsTrigger value="github">GitHub</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
          </TabsList>
          <TabsContent value="ai">
            <LlmSettings />
          </TabsContent>
          <TabsContent value="github" className="grid gap-6">
            <GithubSettings />
            <SandboxSettings />
          </TabsContent>
          <TabsContent value="notifications">
            <ChannelsSettings />
          </TabsContent>
          <TabsContent value="account">
            <AccountSettings />
          </TabsContent>
        </Tabs>
      </PageBody>
    </>
  );
}
