import type { Metadata } from "next";
import { OverviewView } from "@/modules/overview/components/overview-view";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return <OverviewView />;
}
