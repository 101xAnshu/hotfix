import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { GITHUB_URL, INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { HeartbeatArt } from "./heartbeat";
import { IncidentReplay } from "./incident-replay";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <HeartbeatArt className="absolute inset-x-0 top-0 h-[460px] w-full opacity-90" />
      <div className="absolute inset-x-0 top-0 h-[460px] bg-[linear-gradient(to_bottom,transparent_55%,var(--background))]" />

      <div className="relative px-6 pt-20 sm:px-12 md:pt-28">
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-7 items-center gap-2 border border-border bg-background/70 pr-2 pl-1 text-xs text-muted-foreground backdrop-blur hover:text-foreground"
        >
          <span className="bg-mint px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground">
            MIT
          </span>
          Open source, bring your own key
          <ArrowRightIcon className="size-3" />
        </a>

        <div className="mt-7 grid gap-8 md:grid-cols-[1.3fr_1fr] md:items-end">
          <h1 className="heading-display text-[46px] sm:text-[68px]">
            Errors in.
            <br />
            <span className="text-muted-foreground/60">Fix PRs out.</span>
          </h1>
          <div className="max-w-[400px] pb-2">
            <p className="text-[15.5px] leading-relaxed text-muted-foreground">
              Hotfix is an open-source on-call engineer. It reads your production errors, finds the
              root cause in your code, and opens a pull request you can merge from your phone.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <Button asChild size="lg">
                <Link href="/signup">
                  Start free <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                  Self-host it
                </a>
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-6">
          <CopyCommand command={INSTALL_CMD} />
        </div>
      </div>

      <div
        id="replay"
        className="relative mt-16 scroll-mt-20 border-t border-border bg-dots px-4 py-10 sm:px-10 md:py-14"
      >
        <div className="pointer-events-none absolute inset-0 bg-glow" />
        <div className="relative">
          <IncidentReplay />
        </div>
      </div>
    </section>
  );
}
