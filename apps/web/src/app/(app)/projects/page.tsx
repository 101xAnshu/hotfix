import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectsView } from "@/modules/projects/components/projects-view";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return (
    <Suspense>
      <ProjectsView />
    </Suspense>
  );
}
