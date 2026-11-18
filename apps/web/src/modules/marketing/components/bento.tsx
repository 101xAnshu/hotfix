import {
  CpuIcon,
  DeviceMobileIcon,
  FingerprintIcon,
  ShieldCheckIcon,
  StackIcon,
} from "@phosphor-icons/react/dist/ssr";
import { SectionLabel } from "@/components/common/section-label";
import { cn } from "@/lib/utils";
import { Section, SectionIntro } from "./frame";

function Card({
  icon: Icon,
  title,
  body,
  children,
  className,
}: {
  icon: typeof CpuIcon;
  title: string;
  body: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group flex flex-col border border-border bg-card transition-colors hover:border-border-strong",
        className,
      )}
    >
      <div className="relative flex min-h-[200px] flex-1 items-center justify-center overflow-hidden border-b border-border bg-dots p-6">
        {children}
      </div>
      <div className="flex gap-3 p-5">
        <Icon className="mt-0.5 size-4 shrink-0 text-mint" />
        <div>
          <h3 className="text-[15px] font-medium tracking-tight">{title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
        </div>
      </div>
    </div>
  );
}

export function Bento() {
  return (
    <Section id="features" index="04">
      <div className="px-6 py-20 sm:px-12">
        <SectionIntro
          label={<SectionLabel>Features</SectionLabel>}
          title="Everything on-call does."
          muted="Minus the 3am wake-up."
        />
        <div className="mt-12 grid gap-4 md:grid-cols-6">
          <Card
            className="md:col-span-4"
            icon={ShieldCheckIcon}
            title="Patches are checked before they ship"
            body="Every edit is applied to your real files first. If one doesn't fit, the model gets one repair round. If it still doesn't, you get manual steps instead of a broken PR."
          >
            <div className="w-full max-w-[460px] border border-border bg-background font-mono text-[12px]">
              <div className="flex items-center justify-between border-b border-border px-3 py-2 text-muted-foreground">
                <span>src/lib/auth.ts</span>
                <span className="text-mint">applies cleanly ✓</span>
              </div>
              <div className="px-3 py-1 leading-[1.8] text-faint">
                export async function getUser() {"{"}
              </div>
              <div className="px-3 leading-[1.8] text-faint">
                {"  "}const session = await getSession();
              </div>
              <div className="bg-mint/[0.08] px-3 leading-[1.8] text-mint">
                + if (!session?.user) return null;
              </div>
              <div className="px-3 pb-1 leading-[1.8] text-faint">
                {"  "}return db.user.find(session.user.id);
              </div>
            </div>
          </Card>
          <Card
            className="md:col-span-2"
            icon={DeviceMobileIcon}
            title="Merge from your phone"
            body="Telegram buttons work even when Hotfix runs on a laptop."
          >
            <div className="w-full max-w-[220px] border border-border bg-background p-3 text-xs">
              <div className="text-muted-foreground">Hotfix · now</div>
              <div className="mt-1 text-foreground">Fix ready: checkout crash</div>
              <div className="mt-3 grid grid-cols-2 gap-1">
                <span className="bg-mint py-1.5 text-center font-medium text-primary-foreground">
                  Merge
                </span>
                <span className="border border-border py-1.5 text-center text-muted-foreground">
                  Dismiss
                </span>
              </div>
            </div>
          </Card>
          <Card
            className="md:col-span-2"
            icon={CpuIcon}
            title="Any model, your key"
            body="Claude, GPT, OpenRouter or a local model. Keys are encrypted at rest."
          >
            <div className="grid w-full max-w-[220px] grid-cols-2 gap-1.5 text-xs">
              {["Claude", "GPT", "OpenRouter", "Ollama"].map((m, i) => (
                <span
                  key={m}
                  className={cn(
                    "border px-2 py-2 text-center",
                    i === 0
                      ? "border-mint/50 bg-mint/10 text-mint"
                      : "border-border text-muted-foreground",
                  )}
                >
                  {m}
                </span>
              ))}
            </div>
          </Card>
          <Card
            className="md:col-span-2"
            icon={FingerprintIcon}
            title="Noise becomes one incident"
            body="Ids, numbers and URLs are stripped before fingerprinting, so 214 events stay one incident."
          >
            <div className="flex items-center gap-3 font-mono text-xs">
              <div className="flex flex-col gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="border border-destructive/30 px-2 py-1 text-destructive/80"
                    style={{ opacity: 1 - i * 0.2 }}
                  >
                    TypeError ×{[87, 64, 41, 22][i]}
                  </span>
                ))}
              </div>
              <span className="text-faint">→</span>
              <span className="border border-mint/50 bg-mint/10 px-2.5 py-2 text-mint">
                HF-03K · 214
              </span>
            </div>
          </Card>
          <Card
            className="md:col-span-2"
            icon={StackIcon}
            title="Self-hosted in one command"
            body="Postgres, API, worker and web. Your data never leaves your box."
          >
            <div className="w-full max-w-[240px] border border-border bg-background p-3 font-mono text-[11.5px] leading-[1.9]">
              <div className="text-faint">$ docker compose up -d</div>
              {["postgres", "api", "worker", "web"].map((s) => (
                <div key={s} className="flex justify-between">
                  <span className="text-muted-foreground">{s}</span>
                  <span className="text-mint">healthy</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </Section>
  );
}
