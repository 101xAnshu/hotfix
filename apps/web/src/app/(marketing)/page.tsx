import { Bento } from "@/modules/marketing/components/bento";
import { Faq } from "@/modules/marketing/components/faq";
import { PageFrame } from "@/modules/marketing/components/frame";
import { Hero } from "@/modules/marketing/components/hero";
import { Hub } from "@/modules/marketing/components/hub";
import { LocalMode } from "@/modules/marketing/components/local-mode";
import { OpenSource } from "@/modules/marketing/components/open-source";
import { SiteFooter } from "@/modules/marketing/components/site-footer";
import { SiteHeader } from "@/modules/marketing/components/site-header";
import { StatusStrip } from "@/modules/marketing/components/status-strip";
import { Steps } from "@/modules/marketing/components/steps";
import { TimeCompare } from "@/modules/marketing/components/time-compare";

export default function LandingPage() {
  return (
    <div className="marketing bg-background">
      <SiteHeader />
      <PageFrame>
        <main>
          <Hero />
          <StatusStrip />
          <Hub />
          <Steps />
          <TimeCompare />
          <Bento />
          <LocalMode />
          <OpenSource />
          <Faq />
        </main>
        <SiteFooter />
      </PageFrame>
    </div>
  );
}
