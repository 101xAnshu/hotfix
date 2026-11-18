import { CheckIcon, GitPullRequestIcon } from "@phosphor-icons/react/dist/ssr";
import { SectionLabel } from "@/components/common/section-label";
import { Section, SectionIntro } from "./frame";

function Visual({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex h-[180px] items-center justify-center overflow-hidden border-b border-border bg-surface bg-dots px-5">
      {children}
    </div>
  );
}

const STEPS = [
  {
    n: "01",
    title: "Connect a source",
    body: "Paste one URL into a Vercel drain or Sentry, or wrap a command with the CLI.",
    visual: (
      <div className="w-full max-w-[260px] border border-border bg-background p-3 font-mono text-[11.5px]">
        <div className="text-faint">POST /ingest/hf_••••/vercel</div>
        <div className="mt-1.5 flex items-center gap-2 text-mint">
          <CheckIcon className="size-3" weight="bold" /> 200 · 3 events accepted
        </div>
      </div>
    ),
  },
  {
    n: "02",
    title: "Add your keys",
    body: "Your model key for diagnoses, and a GitHub token so Hotfix can read code and open PRs.",
    visual: (
      <div className="w-full max-w-[260px] space-y-1.5">
        {[
          ["Anthropic", "sk-a••••Qx"],
          ["GitHub", "github_pat_••••"],
        ].map(([k, v]) => (
          <div
            key={k}
            className="flex items-center justify-between border border-border bg-background px-3 py-2 text-xs"
          >
            <span>{k}</span>
            <span className="font-mono text-faint">{v}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: "03",
    title: "Merge the fix",
    body: "When something breaks, the PR shows up with the root cause. Review it, tap merge, done.",
    visual: (
      <div className="w-full max-w-[260px] border border-border bg-background">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs">
          <GitPullRequestIcon className="size-3.5 text-mint" /> fix: guard empty cart
        </div>
        <div className="flex items-center justify-between px-3 py-2">
          <span className="font-mono text-[11px] text-faint">+1 −1</span>
          <span className="bg-mint px-2 py-0.5 text-[11px] font-medium text-primary-foreground">
            Merge
          </span>
        </div>
      </div>
    ),
  },
];

export function Steps() {
  return (
    <Section index="02">
      <div className="px-6 py-20 sm:px-12">
        <SectionIntro
          label={<SectionLabel>Setup</SectionLabel>}
          title="Live in three steps."
          muted="No agents to babysit."
        />
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.n} className="relative border border-border bg-card">
              <Visual>{s.visual}</Visual>
              <div className="p-5">
                <span className="inline-flex h-6 items-center border border-border px-2 font-mono text-[11px] text-mint">
                  Step {s.n}
                </span>
                <h3 className="mt-3 text-[17px] font-medium tracking-tight">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
              {i < STEPS.length - 1 && (
                <span
                  aria-hidden
                  className="absolute top-[90px] -right-4 hidden h-px w-4 border-t border-dashed border-border-strong md:block"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
