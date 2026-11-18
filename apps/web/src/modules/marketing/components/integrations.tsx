import {
  BellRingingIcon,
  CpuIcon,
  GithubLogoIcon,
  PlugsConnectedIcon,
} from "@phosphor-icons/react/dist/ssr";
import { SectionLabel } from "@/components/common/section-label";
import { MODELS, NOTIFY, SOURCES } from "../constants";

const GROUPS = [
  {
    icon: PlugsConnectedIcon,
    title: "Ingest from anywhere",
    body: "Vercel log drains, Sentry webhooks, raw Docker logs, any JSON over HTTP — or wrap your dev server with the CLI.",
    items: SOURCES,
  },
  {
    icon: GithubLogoIcon,
    title: "Reads & fixes your repo",
    body: "Maps stack frames to files, checks the commits that touched them, and opens a single-commit PR on a hotfix/* branch.",
    items: ["GitHub", "Monorepos", "Draft PRs", "Squash merge"],
  },
  {
    icon: BellRingingIcon,
    title: "Pings you where you are",
    body: "Rich messages with one-tap Merge / Dismiss / Open PR actions. Signed links expire after 7 days.",
    items: NOTIFY,
  },
  {
    icon: CpuIcon,
    title: "Any model. Your key.",
    body: "Claude, GPT, anything on OpenRouter, or a local model via Ollama. Keys are AES-256-GCM encrypted at rest.",
    items: MODELS,
  },
];

export function Integrations() {
  return (
    <section id="integrations" className="border-b border-border">
      <div className="mx-auto max-w-[1200px] px-5 py-24">
        <SectionLabel>Integrations</SectionLabel>
        <h2 className="heading-section mt-5 max-w-[600px] text-[34px] sm:text-[44px]">
          Plugs into the stack you already ship on.
        </h2>
        <div className="mt-14 grid border-t border-l border-border sm:grid-cols-2">
          {GROUPS.map((g) => (
            <div
              key={g.title}
              className="group border-r border-b border-border p-7 transition-colors hover:bg-card"
            >
              <g.icon className="size-6 text-mint" />
              <h3 className="mt-5 text-lg font-medium tracking-tight">{g.title}</h3>
              <p className="mt-2 max-w-[440px] text-[15px] leading-relaxed text-muted-foreground">
                {g.body}
              </p>
              <div className="mt-6 flex flex-wrap gap-1.5">
                {g.items.map((item) => (
                  <span
                    key={item}
                    className="border border-border px-2 py-1 font-mono text-[11px] uppercase text-faint group-hover:border-border-strong group-hover:text-muted-foreground"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
