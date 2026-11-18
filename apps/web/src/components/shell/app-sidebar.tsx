"use client";

import {
  BellIcon,
  BookOpenIcon,
  CaretUpDownIcon,
  ChartLineIcon,
  CpuIcon,
  FolderIcon,
  GearIcon,
  GithubLogoIcon,
  PlusIcon,
  SignOutIcon,
  SirenIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Logo } from "@/components/common/logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { compactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLogout, useMe } from "@/modules/auth/hooks/use-auth";
import { DOCS_URL, GITHUB_URL } from "@/modules/marketing/constants";
import { useAnalytics } from "@/modules/overview/hooks/use-analytics";
import { useOverview } from "@/modules/overview/hooks/use-overview";
import { useProjects } from "@/modules/projects/hooks/use-projects";
import { useSettings } from "@/modules/settings/hooks/use-settings";

const MAIN = [
  { href: "/overview", label: "Overview", icon: ChartLineIcon },
  { href: "/incidents", label: "Incidents", icon: SirenIcon },
  { href: "/projects", label: "Projects", icon: FolderIcon },
] as const;

const CONFIGURE = [
  { tab: "ai", label: "AI provider", icon: CpuIcon },
  { tab: "github", label: "GitHub", icon: GithubLogoIcon },
  { tab: "notifications", label: "Notifications", icon: BellIcon },
  { tab: "account", label: "Settings", icon: GearIcon },
] as const;

/** This month's BYOK token spend — useful since you pay your provider directly. */
function UsageMeter() {
  const { data } = useAnalytics("7d");
  const settings = useSettings();
  if (!data) return null;
  const { inputTokens, outputTokens, analyses, since } = data.usage;
  const total = inputTokens + outputTokens;
  const month = new Date(since).toLocaleString("en", { month: "long", timeZone: "UTC" });
  return (
    <div className="mx-2 border border-sidebar-border bg-background/40 p-3 group-data-[collapsible=icon]:hidden">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">AI usage · {month}</span>
        <span className="font-mono text-faint">{analyses} runs</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="heading-section text-[20px] text-foreground tabular-nums">
          {compactNumber(total)}
        </span>
        <span className="text-xs text-faint">tokens</span>
      </div>
      <div className="mt-2.5 flex h-2 gap-0.5">
        <div
          className="h-full bg-mint"
          style={{ width: `${total ? (inputTokens / total) * 100 : 0}%` }}
          title={`${inputTokens.toLocaleString()} input tokens`}
        />
        <div
          className="h-full bg-info"
          style={{ width: `${total ? (outputTokens / total) * 100 : 0}%` }}
          title={`${outputTokens.toLocaleString()} output tokens`}
        />
        {total === 0 && <div className="h-full flex-1 bg-muted" />}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[10.5px] text-faint">
        <span>in {compactNumber(inputTokens)}</span>
        <span>out {compactNumber(outputTokens)}</span>
      </div>
      <div className="mt-2 truncate text-[11px] text-faint">
        {settings.data?.llm.model ? `on ${settings.data.llm.model}` : "No model connected"}
      </div>
    </div>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  const params = useSearchParams();
  const me = useMe();
  const logout = useLogout();
  const overview = useOverview();
  const projects = useProjects();
  const settingsTab = pathname === "/settings" ? (params.get("tab") ?? "ai") : null;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-4 group-data-[collapsible=icon]:px-2">
        <Logo href="/overview" className="group-data-[collapsible=icon]:[&>span]:hidden" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {MAIN.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                      <Link href={item.href}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.href === "/incidents" && !!overview.data?.openIncidents && (
                      <SidebarMenuBadge className="font-mono text-[11px] text-destructive">
                        {overview.data.openIncidents}
                      </SidebarMenuBadge>
                    )}
                    {item.href === "/overview" && !!overview.data?.workingCount && (
                      <SidebarMenuBadge>
                        <span className="size-1.5 animate-pulse rounded-full bg-mint" />
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Projects</SidebarGroupLabel>
          <SidebarGroupAction asChild title="New project">
            <Link href="/projects?new=1">
              <PlusIcon />
            </Link>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu>
              {projects.data?.map((p) => (
                <SidebarMenuItem key={p.id}>
                  <SidebarMenuButton
                    asChild
                    size="sm"
                    isActive={pathname === `/projects/${p.id}`}
                    tooltip={p.name}
                  >
                    <Link href={`/projects/${p.id}`}>
                      <span
                        className={cn(
                          "size-2 shrink-0",
                          p.openIncidents ? "bg-destructive" : "bg-mint",
                        )}
                      />
                      <span className="truncate">{p.name}</span>
                    </Link>
                  </SidebarMenuButton>
                  {p.openIncidents > 0 && (
                    <SidebarMenuBadge className="font-mono text-[11px] text-faint">
                      {p.openIncidents}
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Configure</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {CONFIGURE.map((item) => (
                <SidebarMenuItem key={item.tab}>
                  <SidebarMenuButton
                    asChild
                    size="sm"
                    isActive={settingsTab === item.tab}
                    tooltip={item.label}
                  >
                    <Link href={`/settings?tab=${item.tab}`}>
                      <item.icon />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator />
        <SidebarGroup>
          <SidebarGroupLabel>Resources</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild size="sm" tooltip="Docs">
                  <a href={DOCS_URL} target="_blank" rel="noreferrer">
                    <BookOpenIcon />
                    <span>Docs</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild size="sm" tooltip="Star on GitHub">
                  <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                    <GithubLogoIcon />
                    <span>Star on GitHub</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border pt-3">
        <UsageMeter />
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <div className="flex size-8 shrink-0 items-center justify-center bg-mint/15 font-mono text-xs font-semibold text-mint">
                    {me.data?.name
                      .split(" ")
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase() ?? "··"}
                  </div>
                  <div className="grid min-w-0 flex-1 text-left leading-tight">
                    <span className="truncate text-sm">{me.data?.name ?? "…"}</span>
                    <span className="truncate text-xs text-faint">{me.data?.email}</span>
                  </div>
                  <CaretUpDownIcon className="ml-auto size-4 text-faint" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="start"
                className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
              >
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm">{me.data?.workspaceName}</div>
                  <div className="text-xs text-faint">{me.data?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings?tab=account">
                    <GearIcon /> Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => logout.mutate()}>
                  <SignOutIcon /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
