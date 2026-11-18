import { CheckIcon, GitPullRequestIcon, WarningIcon } from "@phosphor-icons/react/dist/ssr";
import { SectionLabel } from "@/components/common/section-label";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative mt-6 h-[230px] overflow-hidden border border-border bg-surface bg-dots">
      <div className="absolute inset-x-6 top-8 bottom-0 border border-b-0 border-border bg-card shadow-[0_10px_40px_-20px_rgb(0_0_0/0.25)]">
        {children}
      </div>
    </div>
  );
}

const STEPS = [
  {
    title: "Catch",
    body: "Point a Vercel log drain, Sentry webhook, Docker logs or our CLI at Hotfix. Errors are grouped by fingerprint, not by spam.",
    frame: (
      <div className="font-mono text-[11.5px] leading-6">
        <div className="flex items-center justify-between border-b border-border px-4 py-2 text-[10px] uppercase tracking-wider text-faint">
          <span>vercel · production</span>
          <span className="text-destructive">● 37 events</span>
        </div>
        <div className="px-4 py-3 text-muted-foreground">
          <div className="text-foreground/50">GET /dashboard 500 in 81ms</div>
          <div className="text-destructive">⨯ TypeError: Cannot read properties</div>
          <div className="text-destructive"> of undefined (reading &apos;email&apos;)</div>
          <div className="pl-4 text-faint">at getUser (src/lib/auth.ts:42)</div>
          <div className="pl-4 text-faint">at Page (src/app/dashboard/page.tsx:12)</div>
        </div>
      </div>
    ),
  },
  {
    title: "Diagnose",
    body: "It reads the failing files, recent commits and your stack, then explains the root cause like a senior engineer would.",
    frame: (
      <div className="text-[13px]">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-faint">
          <WarningIcon className="size-3.5 text-warning" /> root cause · 92% confidence
        </div>
        <div className="space-y-2 px-4 py-3 leading-relaxed text-muted-foreground">
          <p>
            <code className="bg-muted px-1 font-mono text-[12px] text-foreground">getUser()</code>{" "}
            assumes a session, but commit <span className="font-mono text-foreground">a91f2c</span>{" "}
            made the dashboard reachable while logged out.
          </p>
          <p className="text-faint">Suspect: “feat: public dashboard preview”</p>
        </div>
      </div>
    ),
  },
  {
    title: "Fix & merge",
    body: "A minimal patch is validated against your real code, pushed as a PR, and sent to your phone with a merge button.",
    frame: (
      <div className="text-[13px]">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <GitPullRequestIcon className="size-4 text-mint" />
          <span className="text-foreground">fix: guard missing session in getUser</span>
        </div>
        <div className="flex gap-2 border-b border-border px-4 py-2.5 font-mono text-[11px]">
          <span className="border border-mint/40 px-1.5 text-mint">+3</span>
          <span className="border border-destructive/40 px-1.5 text-destructive">−1</span>
          <span className="text-faint">src/lib/auth.ts</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-3 text-mint">
          <CheckIcon className="size-4" />{" "}
          <span className="text-muted-foreground">Opened PR #142 · merged from Telegram</span>
        </div>
      </div>
    ),
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="theme-light border-b border-border">
      <div className="mx-auto max-w-[1200px] px-5 py-24">
        <SectionLabel>How it works</SectionLabel>
        <h2 className="heading-section mt-5 max-w-[640px] text-[34px] sm:text-[44px]">
          From stack trace to merged PR.
          <br />
          While you sleep.
        </h2>
        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <div key={s.title}>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-faint">0{i + 1}</span>
                <h3 className="text-lg font-medium tracking-tight">{s.title}</h3>
              </div>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
              <Frame>{s.frame}</Frame>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
