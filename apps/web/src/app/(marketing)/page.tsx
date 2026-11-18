import { ClosingCta, Footer, HotfixMd } from "@/modules/marketing/components/closing";
import { Faq } from "@/modules/marketing/components/faq";
import { Hero } from "@/modules/marketing/components/hero";
import { HowItWorks } from "@/modules/marketing/components/how-it-works";
import { Integrations } from "@/modules/marketing/components/integrations";
import { AnnouncementBar, Navbar } from "@/modules/marketing/components/navbar";
import { PhoneDemo } from "@/modules/marketing/components/phone-demo";
import { SelfHost } from "@/modules/marketing/components/self-host";
import { TerminalDemo } from "@/modules/marketing/components/terminal-demo";

export default function LandingPage() {
  return (
    <>
      <AnnouncementBar />
      <Navbar />
      <main>
        <Hero />
        <HowItWorks />
        <PhoneDemo />
        <Integrations />
        <TerminalDemo />
        <SelfHost />
        <Faq />
        <HotfixMd />
        <ClosingCta />
      </main>
      <Footer />
    </>
  );
}
