import type { Metadata } from "next";
import { Suspense } from "react";
import { IncidentDetailView } from "@/modules/incidents/components/incident-detail-view";

export const metadata: Metadata = { title: "Incident" };

export default function IncidentPage() {
  return (
    <Suspense>
      <IncidentDetailView />
    </Suspense>
  );
}
