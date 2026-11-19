import { Achievements } from "@/modules/marketing/components/achievements";
import { Crafting } from "@/modules/marketing/components/crafting";
import { Dawn } from "@/modules/marketing/components/dawn";
import { Faq } from "@/modules/marketing/components/faq";
import { Hero } from "@/modules/marketing/components/hero";
import { Inventory } from "@/modules/marketing/components/inventory";
import { NightShift } from "@/modules/marketing/components/night-shift";
import { SiteFooter } from "@/modules/marketing/components/site-footer";
import { SiteHeader } from "@/modules/marketing/components/site-header";

/** One night on call, told top to bottom: 3am, sunrise, and the day after. */
export default function LandingPage() {
  return (
    <div className="marketing min-h-screen bg-white">
      <SiteHeader />
      <main>
        <Hero />
        <NightShift />
        <Dawn />
        <Crafting />
        <Inventory />
        <Achievements />
        <Faq />
      </main>
      <SiteFooter />
    </div>
  );
}
