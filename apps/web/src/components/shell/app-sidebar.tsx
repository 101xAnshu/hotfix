"use client";

import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  CaretUpDownIcon,
  FolderIcon,
  GearIcon,
  GithubLogoIcon,
  HouseIcon,
  PlusIcon,
  SignOutIcon,
  SirenIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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

/** Tokens spent on your own key over the last 7 days. */
function UsageMeter() {
  const { data } = useAnalytics("7d");
  const settings = useSettings();
  if (!data || !settings.data) return null;
  const model = settings.data.llm.model;
  if (!settings.data.llm.provider) {
    return (
      <Link
        href="/settings?tab=ai"
        className="mx-1 flex items-center gap-2.5 rounded-lg p-2.5 text-[12.5px] text-muted-foreground shadow-[0_0_0_1px_rgb(255_255_255/0.06)] transition-colors duration-150 hover:bg-white/[0.04] hover:text-foreground group-data-[collapsible=icon]:hidden"
      >
        <span className="size-1.5 shrink-0 rounded-full bg-warning" />
        <span className="flex-1">Connect an AI model</span>
        <ArrowRightIcon className="size-3.5" />
      </Link>
    );
  }
  const { inputTokens, outputTokens, analyses } = data.usage;
  return (
    <Link
      href="/overview?tab=analytics"
      className="mx-1 block rounded-lg px-2.5 py-2 transition-colors duration-150 hover:bg-white/[0.04] group-data-[collapsible=icon]:hidden"
    >
      <div className="flex items-baseline justify-between gap-2 text-[12px] text-faint">
        <span>AI usage, 7 days</span>
        <span className="tabular-nums">
          {analyses} {analyses === 1 ? "run" : "runs"}
        </span>
      </div>
      <div className="mt-1 text-[14px] font-medium tabular-nums text-foreground">
        {compactNumber(inputTokens + outputTokens)}{" "}
        <span className="text-[12px] font-normal text-faint">tokens</span>
      </div>
      <div className="mt-0.5 truncate font-mono text-[11px] text-faint" title={model ?? ""}>
        {model}
      </div>
    </Link>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  const me = useMe();
  const logout = useLogout();
  const overview = useOverview();
  const projects = useProjects();
  const is = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  // Inside a project, the project row is the highlight; "Projects" is only the list itself.
  const active = (href: string) => (href === "/projects" ? pathname === href : is(href));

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
                  <SidebarMenuButton asChild isActive={active(item.href)} tooltip={item.label}>
                    <Link href={item.href}>
                      <item.icon weight={active(item.href) ? "fill" : "regular"} />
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

        {/* Settings has its own tabs, so the sidebar links to it once instead of repeating them. */}
        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={pathname === "/settings"} tooltip="Settings">
                  <Link href="/settings">
                    <GearIcon weight={pathname === "/settings" ? "fill" : "regular"} />
                    <span>Settings</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Docs">
                  <a href={DOCS_URL} target="_blank" rel="noreferrer">
                    <BookOpenIcon />
                    <span>Docs</span>
                    <ArrowUpRightIcon className="ml-auto size-3 text-faint" />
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
