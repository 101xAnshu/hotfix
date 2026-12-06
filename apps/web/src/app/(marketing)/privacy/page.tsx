import type { Metadata } from "next";
import { PRIVACY } from "@/modules/legal/content";
import { LegalPage } from "@/modules/legal/legal-page";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Page() {
  return <LegalPage doc={PRIVACY} />;
}
