"use client";

import {
  CaretUpDownIcon,
  ChartLineIcon,
  FolderIcon,
  GearIcon,
  GithubLogoIcon,
  SignOutIcon,
  SirenIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useLogout, useMe } from "@/modules/auth/hooks/use-auth";
import { GITHUB_URL } from "@/modules/marketing/constants";
import { useOverview } from "@/modules/overview/hooks/use-overview";
import { useProjects } from "@/modules/projects/hooks/use-projects";

const NAV = [
  { href: "/overview", label: "Overview", icon: ChartLineIcon },
  { href: "/incidents", label: "Incidents", icon: SirenIcon },
  { href: "/projects", label: "Projects", icon: FolderIcon },
  { href: "/settings", label: "Settings", icon: GearIcon },
] as const;

export function AppSidebar() {
  const pathname = usePathname();
  const me = useMe();
  const logout = useLogout();
  const overview = useOverview();
  const projects = useProjects();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border px-4 group-data-[collapsible=icon]:px-2">
        <Logo href="/overview" className="group-data-[collapsible=icon]:[&>span]:hidden" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => {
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
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {!!projects.data?.length && (
          <SidebarGroup>
            <SidebarGroupLabel className="font-mono uppercase">Projects</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {projects.data.map((p) => (
                  <SidebarMenuItem key={p.id}>
                    <SidebarMenuButton
                      asChild
                      size="sm"
                      isActive={pathname === `/projects/${p.id}`}
                      tooltip={p.name}
                    >
                      <Link href={`/projects/${p.id}`}>
                        <span
                          className={
                            p.openIncidents
                              ? "size-1.5 shrink-0 bg-destructive"
                              : "size-1.5 shrink-0 bg-mint"
                          }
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
        )}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="sm" tooltip="Star on GitHub">
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                <GithubLogoIcon />
                <span>Star on GitHub</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
                  <div className="flex size-8 shrink-0 items-center justify-center border border-border-strong bg-muted font-mono text-xs uppercase">
                    {me.data?.name.slice(0, 2) ?? "··"}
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
                  <Link href="/settings">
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
