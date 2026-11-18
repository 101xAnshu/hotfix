"use client";

import type { IncidentDetailDTO, ProjectDTO } from "@hotfix/shared";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { skipToken, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { qk } from "@/lib/query-keys";
import { useHydrated } from "@/lib/use-hydrated";
import { useUiStore } from "@/stores/ui-store";
import { AppSidebar } from "./app-sidebar";
import { CommandMenu } from "./command-menu";

const LABELS: Record<string, string> = {
  overview: "Overview",
  incidents: "Incidents",
  projects: "Projects",
  settings: "Settings",
  onboarding: "Get started",
};

/** Show "HF-001" / the project name instead of a raw id, using whatever is already in the query cache. */
function SegmentLabel({ parent, part }: { parent?: string; part: string }) {
  const incident = useQuery<IncidentDetailDTO>({ queryKey: qk.incident(part), queryFn: skipToken });
  const project = useQuery<ProjectDTO>({ queryKey: qk.project(part), queryFn: skipToken });
  if (LABELS[part]) return <>{LABELS[part]}</>;
  if (parent === "incidents" && incident.data) return <>{incident.data.shortId}</>;
  if (parent === "projects" && project.data)
    return <span className="normal-case">{project.data.name}</span>;
  return <>{part.length > 12 ? `${part.slice(0, 8)}…` : part}</>;
}

function Crumbs() {
  const parts = usePathname().split("/").filter(Boolean);
  return (
    <Breadcrumb>
      <BreadcrumbList className="text-[13px]">
        {parts.map((part, i) => {
          const href = `/${parts.slice(0, i + 1).join("/")}`;
          const label = <SegmentLabel parent={parts[i - 1]} part={part} />;
          const last = i === parts.length - 1;
          return (
            <Fragment key={href}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {last ? (
                  <BreadcrumbPage>{label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href={href}>{label}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const hydrated = useHydrated();
  // Everything in the app is per-user client data (behind auth, no SEO), so render it after hydration.
  if (!hydrated) return <div className="min-h-screen bg-background" aria-busy="true" />;
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="h-5!" />
          <Crumbs />
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="hidden w-64 justify-start text-muted-foreground normal-case sm:inline-flex"
            >
              <MagnifyingGlassIcon />
              <span className="font-sans text-[13px] tracking-normal">Search…</span>
              <Kbd className="ml-auto">⌘K</Kbd>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setCommandOpen(true)}
              className="sm:hidden"
              aria-label="Search"
            >
              <MagnifyingGlassIcon />
            </Button>
          </div>
        </header>
        <div className="flex-1">{children}</div>
      </SidebarInset>
      <CommandMenu />
    </SidebarProvider>
  );
}
