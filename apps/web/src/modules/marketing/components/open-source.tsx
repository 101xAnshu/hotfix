import { CheckIcon, MinusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { CodeBlock } from "@/components/common/code-block";
import { SectionLabel } from "@/components/common/section-label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { GITHUB_URL } from "../constants";
import { Section, SectionIntro } from "./frame";

const INSTALL = `git clone ${GITHUB_URL} && cd hotfix
cp .env.example .env     # set ENCRYPTION_KEY + SESSION_SECRET
docker compose up -d     # → http://localhost:3000`;

const ROWS: [string, boolean, boolean][] = [
  ["Bring your own model key", true, false],
  ["Run local models (Ollama, LM Studio)", true, false],
  ["Data stays in your Postgres", true, false],
  ["Read and fork the source", true, false],
  ["Opens PRs, never pushes to main", true, true],
  ["Per-seat pricing", false, true],
];

function Mark({ on }: { on: boolean }) {
  return on ? (
    <CheckIcon className="size-4 text-mint" weight="bold" />
  ) : (
    <MinusIcon className="size-4 text-faint" />
  );
}

export function OpenSource() {
  return (
    <Section id="open-source" index="06">
      <div className="px-6 py-20 sm:px-12">
        <SectionIntro
          label={<SectionLabel>Open source</SectionLabel>}
          title="Your keys. Your code."
          muted="Your infrastructure."
          action={
            <Button asChild variant="outline">
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">
                Read the source
              </a>
            </Button>
          }
        />
        <div className="mt-12 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0 border border-border bg-card">
            <div className="grid grid-cols-[minmax(0,1fr)_64px_84px] sm:grid-cols-[minmax(0,1fr)_88px_112px] border-b border-border text-xs text-muted-foreground">
              <span className="px-4 py-3" />
              <span className="border-l border-border px-4 py-3 text-foreground">Hotfix</span>
              <span className="border-l border-border px-4 py-3">Hosted tools</span>
            </div>
            {ROWS.map(([label, a, b]) => (
              <div
                key={label}
                className="grid grid-cols-[minmax(0,1fr)_64px_84px] sm:grid-cols-[minmax(0,1fr)_88px_112px] border-b border-border text-sm last:border-b-0"
              >
                <span className="px-4 py-3 text-muted-foreground">{label}</span>
                <span className="flex items-center border-l border-border px-4">
                  <Mark on={a} />
                </span>
                <span className={cn("flex items-center border-l border-border px-4")}>
                  <Mark on={b} />
                </span>
              </div>
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <CodeBlock code={INSTALL} title="Self-host in three commands" />
            <div className="flex flex-1 flex-col justify-between border border-border bg-card p-5">
              <div>
                <div className="heading-section text-[40px] text-foreground">$0</div>
                <p className="mt-1 text-sm text-muted-foreground">
                  for Hotfix itself. You pay your model provider for tokens, often a few cents per
                  incident, or nothing with a local model.
                </p>
              </div>
              <Button asChild className="mt-5 self-start">
                <Link href="/signup">Start free</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
