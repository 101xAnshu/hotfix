import { Bento } from "@/modules/marketing/components/bento";
import { Compare } from "@/modules/marketing/components/compare";
import { Connect } from "@/modules/marketing/components/connect";
import { Faq } from "@/modules/marketing/components/faq";
import { Hero } from "@/modules/marketing/components/hero";
import { Pillars } from "@/modules/marketing/components/pillars";
import { ReplayBand } from "@/modules/marketing/components/replay-band";
import { SiteFooter } from "@/modules/marketing/components/site-footer";
import { SiteHeader } from "@/modules/marketing/components/site-header";

export default function LandingPage() {
  return (
    <div className="marketing min-h-screen bg-white">
      <SiteHeader />
      <main>
        <Hero />
        <Pillars />
        <ReplayBand />
        <Bento />
        <Compare />
        <Connect />
        <Faq />
      </main>
      <SiteFooter />
    </div>
  );
}
