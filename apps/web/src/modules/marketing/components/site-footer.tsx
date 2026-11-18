import { ArrowRightIcon, GithubLogoIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { DOCS_URL, GITHUB_URL } from "../constants";
import { Hatch } from "./frame";
import { PixelPulse } from "./heartbeat";

const COLUMNS = [
  {
    title: "Product",
    links: [
      ["Incident replay", "#replay"],
      ["How it works", "#how"],
      ["Features", "#features"],
      ["Local mode", "#local"],
    ],
  },
  {
    title: "Resources",
    links: [
      ["Docs", DOCS_URL],
      ["Self-hosting", `${GITHUB_URL}#quick-start-docker`],
      ["CLI", `${GITHUB_URL}/tree/main/apps/cli`],
      ["FAQ", "#faq"],
    ],
  },
  {
    title: "Project",
    links: [
      ["GitHub", GITHUB_URL],
      ["Issues", `${GITHUB_URL}/issues`],
      ["License (MIT)", `${GITHUB_URL}/blob/main/LICENSE`],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer>
      <Hatch />
      <div className="relative overflow-hidden">
        <div className="grid gap-12 px-6 pt-16 pb-10 sm:px-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 className="heading-display text-[38px] sm:text-[50px]">
              Stop babysitting prod.
              <br />
              <span className="text-muted-foreground/60">Let it page a PR.</span>
            </h2>
            <div className="mt-7 flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link href="/signup">
                  Start free <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                  <GithubLogoIcon /> Star on GitHub
                </a>
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-6">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <div className="text-xs text-faint">{col.title}</div>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map(([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        className="text-[13.5px] text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-border px-6 py-5 sm:px-12">
          <Logo />
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-mint shadow-[0_0_6px_var(--mint)]" />
            Open source, MIT licensed
          </span>
        </div>
        <PixelPulse className="block opacity-80" />
      </div>
    </footer>
  );
}
