import { KeyIcon, LockKeyIcon, ShieldCheckIcon } from "@phosphor-icons/react/dist/ssr";
import { CodeBlock } from "@/components/common/code-block";
import { SectionLabel } from "@/components/common/section-label";

const COMPOSE = `git clone https://github.com/101xAnshu/hotfix && cd hotfix
cp .env.example .env          # set ENCRYPTION_KEY + SESSION_SECRET
docker compose up -d          # postgres + api + worker + web
open http://localhost:3000    # sign up, paste your AI key, connect GitHub`;

const POINTS = [
  {
    icon: KeyIcon,
    title: "Bring your own key",
    body: "Hotfix never resells tokens. You pay your model provider directly — or run a local model for $0.",
  },
  {
    icon: LockKeyIcon,
    title: "Your code stays yours",
    body: "Source is fetched on demand to diagnose an incident and never stored. Secrets are encrypted with your key.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Humans merge",
    body: "Hotfix opens PRs, it never pushes to main. Branch protection and CI keep working exactly as before.",
  },
];

const COMPARE = [
  ["Price", "$0 + your model usage", "$$$ per seat / per event"],
  ["Your data", "Your Postgres", "Their cloud"],
  ["Models", "Any (Claude, GPT, Ollama…)", "Whatever they pick"],
  ["Source code", "MIT, fork it", "Closed"],
];

export function SelfHost() {
  return (
    <section id="self-host" className="theme-light border-b border-border">
      <div className="mx-auto max-w-[1200px] px-5 py-24">
        <SectionLabel>Self-host</SectionLabel>
        <div className="mt-5 grid gap-14 md:grid-cols-2">
          <div>
            <h2 className="heading-section text-[34px] sm:text-[44px]">
              Your keys. Your code. Your infra.
            </h2>
            <div className="mt-10 space-y-7">
              {POINTS.map((p) => (
                <div key={p.title} className="flex gap-4">
                  <p.icon className="mt-0.5 size-5 shrink-0 text-mint" />
                  <div>
                    <h3 className="font-medium tracking-tight">{p.title}</h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">
                      {p.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            <div className="dark text-foreground" style={{ colorScheme: "dark" }}>
              <div className="bg-[#111] [--background:#111111] [--border:#262626] [--faint:#6c6c6c] [--foreground:#ededed] [--surface:#0b0b0b]">
                <CodeBlock code={COMPOSE} title="2-minute install" />
              </div>
            </div>
            <table className="w-full border border-border text-left text-sm">
              <thead className="bg-surface font-mono text-[11px] uppercase text-faint">
                <tr>
                  <th className="border-b border-border p-3 font-normal" />
                  <th className="border-b border-l border-border p-3 font-normal text-foreground">
                    Hotfix
                  </th>
                  <th className="border-b border-l border-border p-3 font-normal">Hosted AI SRE</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(([k, a, b]) => (
                  <tr key={k}>
                    <td className="border-b border-border p-3 font-mono text-[11px] uppercase text-faint">
                      {k}
                    </td>
                    <td className="border-b border-l border-border p-3">{a}</td>
                    <td className="border-b border-l border-border p-3 text-muted-foreground">
                      {b}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
