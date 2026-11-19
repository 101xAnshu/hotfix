"use client";

import {
  BellIcon,
  BookOpenIcon,
  CaretUpDownIcon,
  CpuIcon,
  FolderIcon,
  GearIcon,
  GithubLogoIcon,
  HouseIcon,
  PlusIcon,
  SignOutIcon,
  SirenIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LogoMark } from "@/components/common/logo";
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
} from "@/components/ui/sidebar";
import { compactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useLogout, useMe } from "@/modules/auth/hooks/use-auth";
import { DOCS_URL, GITHUB_URL } from "@/modules/marketing/constants";
import { useAnalytics } from "@/modules/overview/hooks/use-analytics";
import { useOverview } from "@/modules/overview/hooks/use-overview";
import { useProjects } from "@/modules/projects/hooks/use-projects";
import { useSettings } from "@/modules/settings/hooks/use-settings";

const groupLabel = "h-7 px-2 text-[12px] font-medium text-faint";

function initials(name?: string) {
  return (
    name
      ?.split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() ?? "··"
  );
}

function WorkspaceHeader() {
  const me = useMe();
  return (
    <Link
      href="/overview"
      className="flex h-11 items-center gap-2.5 rounded-lg px-1.5 transition-colors duration-150 hover:bg-sidebar-accent group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-mint/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_0_0_1px_rgb(62_235_163/0.15)]">
        <LogoMark className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight group-data-[collapsible=icon]:hidden">
        <span className="text-[11.5px] text-faint">Hotfix</span>
        <span className="truncate text-[13.5px] font-medium text-foreground">
          {me.data?.workspaceName ?? "…"}
        </span>
      </span>
    </Link>
  );
}

/** This month's BYOK token spend, split input/output. */
function UsageMeter() {
  const { data } = useAnalytics("7d");
  const settings = useSettings();
  if (!data) return null;
  const { inputTokens, outputTokens, analyses } = data.usage;
  const total = inputTokens + outputTokens;
  return (
    <Link
      href="/overview?tab=analytics"
      className="mx-1 block rounded-lg bg-white/[0.03] p-3 shadow-[0_0_0_1px_rgb(255_255_255/0.05)] transition-colors duration-150 hover:bg-white/[0.05] group-data-[collapsible=icon]:hidden"
    >
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-muted-foreground">AI usage this month</span>
        <span className="tabular-nums text-faint">{analyses} runs</span>
      </div>
      <div className="mt-1.5 text-[15px] font-medium tabular-nums text-foreground">
        {compactNumber(total)} <span className="text-[12px] font-normal text-faint">tokens</span>
      </div>
      <div className="mt-2 flex h-1 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full bg-mint"
          style={{ width: `${total ? (inputTokens / total) * 100 : 0}%` }}
        />
        <div
          className="h-full bg-info"
          style={{ width: `${total ? (outputTokens / total) * 100 : 0}%` }}
        />
      </div>
      <div className="mt-2 truncate text-[11.5px] text-faint">
        {settings.data?.llm.model ?? "Connect a model to start diagnosing"}
      </div>
    </Link>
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
  const is = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const main = [
    { href: "/overview", label: "Overview", icon: HouseIcon, badge: null },
    {
      href: "/incidents",
      label: "Incidents",
      icon: SirenIcon,
      badge: overview.data?.openIncidents ? String(overview.data.openIncidents) : null,
    },
    { href: "/projects", label: "Projects", icon: FolderIcon, badge: null },
  ];
  const configure = [
    { tab: "ai", label: "AI provider", icon: CpuIcon },
    { tab: "github", label: "GitHub", icon: GithubLogoIcon },
    { tab: "notifications", label: "Notifications", icon: BellIcon },
    { tab: "account", label: "Settings", icon: GearIcon },
  ];

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="px-2 pt-3 pb-1">
        <WorkspaceHeader />
      </SidebarHeader>

      <SidebarContent className="gap-1 px-1">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {main.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton asChild isActive={is(item.href)} tooltip={item.label}>
                    <Link href={item.href}>
                      <item.icon weight={is(item.href) ? "fill" : "regular"} />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                  {item.badge && (
                    <SidebarMenuBadge className="rounded-md bg-destructive/12 px-1.5 text-[11px] font-medium text-destructive tabular-nums">
                      {item.badge}
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className={groupLabel}>Projects</SidebarGroupLabel>
          <SidebarGroupAction
            asChild
            title="New project"
            className="rounded-md text-faint hover:text-foreground"
          >
            <Link href="/projects?new=1">
              <PlusIcon />
            </Link>
          </SidebarGroupAction>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {projects.data?.map((p) => (
                <SidebarMenuItem key={p.id}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === `/projects/${p.id}`}
                    tooltip={p.name}
                  >
                    <Link href={`/projects/${p.id}`}>
                      <span className="flex size-4 shrink-0 items-center justify-center">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            p.openIncidents ? "bg-destructive" : "bg-mint",
                          )}
                        />
                      </span>
                      <span className="truncate">{p.name}</span>
                    </Link>
                  </SidebarMenuButton>
                  {p.openIncidents > 0 && (
                    <SidebarMenuBadge className="text-[11px] text-faint tabular-nums">
                      {p.openIncidents}
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className={groupLabel}>Configure</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {configure.map((item) => (
                <SidebarMenuItem key={item.tab}>
                  <SidebarMenuButton
                    asChild
                    isActive={settingsTab === item.tab}
                    tooltip={item.label}
                  >
                    <Link href={`/settings?tab=${item.tab}`}>
                      <item.icon weight={settingsTab === item.tab ? "fill" : "regular"} />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Docs">
                  <a href={DOCS_URL} target="_blank" rel="noreferrer">
                    <BookOpenIcon />
                    <span>Docs</span>
                  </a>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-2 px-2 pb-3">
        <UsageMeter />
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="h-12 data-[state=open]:bg-sidebar-accent">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[12px] font-semibold text-foreground">
                    {initials(me.data?.name)}
                  </span>
                  <span className="grid min-w-0 flex-1 text-left leading-tight">
                    <span className="truncate text-[13px] font-medium text-foreground">
                      {me.data?.name ?? "…"}
                    </span>
                    <span className="truncate text-[11.5px] text-faint">{me.data?.email}</span>
                  </span>
                  <CaretUpDownIcon className="ml-auto size-3.5 text-faint" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="start"
                sideOffset={8}
                className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
              >
                <DropdownMenuLabel className="text-[12px] font-normal text-muted-foreground">
                  Signed in as {me.data?.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings?tab=account">
                    <GearIcon /> Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                    <GithubLogoIcon /> Star on GitHub
                  </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => logout.mutate()}>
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
