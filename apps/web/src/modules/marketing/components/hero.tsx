import { ArrowRightIcon, GithubLogoIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { GITHUB_URL, MARQUEE } from "../constants";
import { IncidentGrid } from "./incident-grid";

export function Hero() {
  return (
    <section className="relative">
      <div className="relative h-[680px] border-b border-border md:h-[720px]">
        <IncidentGrid />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--background)_15%,transparent_70%)]" />
        <div className="relative z-10 flex h-full items-center justify-center px-4">
          <div className="corner-marks w-full max-w-[680px] border border-border-strong bg-background/95 px-6 py-14 text-center shadow-2xl backdrop-blur sm:px-12">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 border border-mint/40 bg-mint/10 px-2.5 py-1 font-mono text-[11px] text-mint"
            >
              <span className="size-1.5 animate-pulse bg-mint" />
              Open source · Bring your own key
            </a>
            <h1 className="heading-display mt-6 text-[44px] text-foreground sm:text-[60px]">
              Prod breaks.
              <br />A fix PR shows up.
            </h1>
            <p className="mx-auto mt-5 max-w-[470px] text-[16px] leading-relaxed text-muted-foreground">
              Hotfix reads your error logs, traces the root cause in your code, and opens a pull
              request with the fix. You tap <span className="text-foreground">merge</span> from your
              phone.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button asChild variant="outline" size="lg">
                <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                  <GithubLogoIcon /> Star on GitHub
                </a>
              </Button>
              <Button asChild size="lg">
                <Link href="/signup">
                  Get started free <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
            </div>
            <p className="mt-4 text-xs italic text-faint">
              Self-host in 2 minutes. Your keys, your code, your infra.
            </p>
          </div>
        </div>
      </div>
      <div className="relative flex h-16 items-center overflow-hidden border-b border-border bg-surface">
        <div className="flex w-max animate-marquee gap-12 pr-12 font-mono text-sm tracking-[0.2em] text-faint">
          {[...MARQUEE, ...MARQUEE].map((m, i) => (
            <span key={`${m}-${i}`} className="flex items-center gap-12">
              {m}
              <span className="text-border-strong">+</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
