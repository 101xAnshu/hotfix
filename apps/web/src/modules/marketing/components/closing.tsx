import { ArrowRightIcon, GithubLogoIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Logo } from "@/components/common/logo";
import { Button } from "@/components/ui/button";
import { GITHUB_URL } from "../constants";

const MD = `# hotfix.md

Hotfix is an open-source, self-hosted AI on-call engineer.

- **Catches** errors from Vercel, Sentry, Docker, the CLI or any HTTP client
- **Groups** them into incidents by fingerprint
- **Diagnoses** the root cause from your code + recent commits
- **Fixes** it with a minimal, validated patch on a hotfix/* branch
- **Pings** you on Telegram, Slack or Discord with one-tap merge

Bring your own model key. MIT licensed.`;

export function HotfixMd() {
  return (
    <section className="border-b border-border bg-grid">
      <div className="mx-auto max-w-[760px] px-5 py-24">
        <div className="border border-border-strong bg-background">
          <div className="border-b border-border px-4 py-2.5 font-mono text-xs text-faint">
            $ cat hotfix.md
          </div>
          <pre className="whitespace-pre-wrap p-5 font-mono text-[13px] leading-[1.8] text-muted-foreground">
            {MD.split("\n").map((line, i) => (
              <div key={i} className={line.startsWith("#") ? "text-mint" : undefined}>
                {line.replace(/\*\*(.*?)\*\*/g, "$1") || " "}
              </div>
            ))}
          </pre>
          <div className="border-t border-border px-4 py-2.5 font-mono text-xs text-faint">
            $ echo &quot;stop babysitting prod&quot;
          </div>
        </div>
      </div>
    </section>
  );
}

export function ClosingCta() {
  return (
    <section className="border-b border-border">
      <div className="mx-auto flex max-w-[1200px] flex-col items-center px-5 py-28 text-center">
        <h2 className="heading-display text-[40px] sm:text-[56px]">Stop babysitting prod.</h2>
        <p className="mt-4 max-w-[460px] text-muted-foreground">
          Spin it up, paste a key, point a log drain at it. Your next 3am error comes with a fix
          attached.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild variant="outline" size="lg">
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">
              <GithubLogoIcon /> View source
            </a>
          </Button>
          <Button asChild size="lg">
            <Link href="/signup">
              Get started free <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-12 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-[280px] text-sm text-faint">
            The open-source, bring-your-own-key AI on-call engineer.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-16 gap-y-2 text-sm text-muted-foreground">
          <a href="#how-it-works" className="hover:text-foreground">
            How it works
          </a>
          <a href={GITHUB_URL} className="hover:text-foreground">
            GitHub
          </a>
          <a href="#integrations" className="hover:text-foreground">
            Integrations
          </a>
          <a href={`${GITHUB_URL}#readme`} className="hover:text-foreground">
            Docs
          </a>
          <a href="#self-host" className="hover:text-foreground">
            Self-host
          </a>
          <a href={`${GITHUB_URL}/blob/main/LICENSE`} className="hover:text-foreground">
            MIT License
          </a>
        </div>
      </div>
      <div className="border-t border-border py-4 text-center font-mono text-[11px] text-faint">
        ++++ built in the open ++++
      </div>
    </footer>
  );
}
