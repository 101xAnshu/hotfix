import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectDetailView } from "@/modules/projects/components/project-detail-view";

export const metadata: Metadata = { title: "Project" };

export default function ProjectPage() {
  return (
    <Suspense>
      <ProjectDetailView />
    </Suspense>
  );
}
