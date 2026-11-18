import type { Metadata } from "next";
import { IncidentsView } from "@/modules/incidents/components/incidents-view";

export const metadata: Metadata = { title: "Incidents" };

export default function IncidentsPage() {
  return <IncidentsView />;
}
