"use client";

import { type ReactNode, useState } from "react";
import { InlineArrow } from "@/components/common/inline-arrow";
import { cn } from "@/lib/utils";
import { BrandLogo, type BrandName } from "./brand-logo";
import { type IconName, PixelIcon } from "./pixel-icons";
import { Container } from "./ui";

type Item = {
  icon: BrandName | Extract<IconName, "cli" | "http">;
  name: string;
  kind: "Source" | "Model" | "Channel" | "Code";
  body: string;
  code: ReactNode;
};

const URL = "$HOTFIX/ingest/<key>";

const ITEMS: Item[] = [
  {
    icon: "vercel",
    name: "Vercel",
    kind: "Source",
    body: "Add a log drain. Runtime errors from every deployment stream in.",
    code: (
      <>
        # Project <InlineArrow /> Settings <InlineArrow /> Log Drains
        {`\nendpoint  ${URL}/vercel\nsources   functions, edge`}
      </>
    ),
  },
  {
    icon: "sentry",
    name: "Sentry",
    kind: "Source",
    body: "Keep Sentry. Point an internal integration's webhook at Hotfix.",
    code: (
      <>
        # Developer Settings <InlineArrow /> Internal Integration
        {`\nwebhook   ${URL}/sentry\nalert     "a new issue is created"`}
      </>
    ),
  },
  {
    icon: "docker",
    name: "Docker",
    kind: "Source",
    body: "Pipe any container's logs. Stack traces are picked out for you.",
    code: "docker logs -f api 2>&1 | npx hotfix-cli pipe",
  },
  {
    icon: "kubernetes",
    name: "Kubernetes",
    kind: "Source",
    body: "Same pipe, any pod.",
    code: "kubectl logs -f deploy/api | npx hotfix-cli pipe",
  },
  {
    icon: "cli",
    name: "Local CLI",
    kind: "Source",
    body: "Wrap your dev server. Crashes on localhost become patches as you code.",
    code: `npx hotfix-cli run -- npm run dev
npx hotfix-cli run --fix-with claude -- bun dev`,
  },
  {
    icon: "http",
    name: "HTTP",
    kind: "Source",
    body: "Anything else: POST a message and a stack trace.",
    code: `curl -X POST ${URL}/events \\
  -d '{"message":"…","stack":"…"}'`,
  },
  {
    icon: "github",
    name: "GitHub",
    kind: "Code",
    body: "Reads the files a trace points at and opens the pull request. Never pushes to main.",
    code: (
      <>
        {"branch  hotfix/hf-03k-checkout\npr      #318 "}
        <InlineArrow /> main (squash)
      </>
    ),
  },
  {
    icon: "postgres",
    name: "Postgres",
    kind: "Code",
    body: "Everything Hotfix knows lives in your own database.",
    code: "docker compose up -d   # api · worker · postgres",
  },
  {
    icon: "claude",
    name: "Claude",
    kind: "Model",
    body: "Anthropic models with structured output. Bring your own key.",
    code: "provider  anthropic\nmodel     claude-opus-5-5",
  },
  {
    icon: "openai",
    name: "OpenAI",
    kind: "Model",
    body: "GPT models through your own API key.",
    code: "provider  openai\nmodel     gpt-5.1",
  },
  {
    icon: "openrouter",
    name: "OpenRouter",
    kind: "Model",
    body: "Hundreds of models behind one key.",
    code: "provider  openrouter\nmodel     anthropic/claude-opus-5-5",
  },
  {
    icon: "ollama",
    name: "Ollama",
    kind: "Model",
    body: "Run fully local. Nothing leaves your machine, and it costs nothing.",
    code: "provider  openai-compatible\nbase_url  http://localhost:11434/v1",
  },
  {
    icon: "telegram",
    name: "Telegram",
    kind: "Channel",
    body: "The full merge-from-your-phone experience, with buttons.",
    code: (
      <>
        /start <InlineArrow /> {"paste your link code\n[ Merge PR #318 ]  [ View diff ]"}
      </>
    ),
  },
  {
    icon: "slack",
    name: "Slack",
    kind: "Channel",
    body: "Incident summaries with a signed Merge link.",
    code: "webhook  https://hooks.slack.com/…",
  },
  {
    icon: "discord",
    name: "Discord",
    kind: "Channel",
    body: "Same summaries for your server's #incidents channel.",
    code: "webhook  https://discord.com/api/webhooks/…",
  },
];

function Glyph({ icon, className }: { icon: Item["icon"]; className?: string }) {
  if (icon === "cli" || icon === "http") return <PixelIcon name={icon} className={className} />;
  return <BrandLogo name={icon} className={className} />;
}

const KIND_TONE: Record<Item["kind"], string> = {
  Source: "bg-[#ffe1db] text-[#a3301f]",
  Model: "bg-[#ffecc9] text-[#8a5300]",
  Channel: "bg-[#dcecff] text-[#1f5fb0]",
  Code: "bg-[#d5f7e6] text-[#0a6b43]",
};

const COLS = 9;

export function Inventory() {
  const [sel, setSel] = useState(0);
  const item = ITEMS[sel]!;
  const slots = Array.from({ length: COLS * 2 }, (_, i) => ITEMS[i] ?? null);

  return (
    <section id="integrations" className="bg-[#f4f4f2] py-28">
      <Container>
        <div className="mx-auto max-w-[620px] text-center">
          <h2 className="text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
            Works with the stack you already have.
          </h2>
          <p className="mx-auto mt-5 max-w-[460px] text-[15.5px] leading-relaxed text-pretty text-muted-foreground">
            Connect your error sources, model and chat app in minutes.
          </p>
        </div>

        <div className="mx-auto mt-14 grid max-w-[980px] items-stretch gap-8 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div className="px-panel flex w-fit max-w-full flex-col justify-center justify-self-center p-4 sm:p-5">
            <div className="mb-3 font-pixel text-[13px] tracking-wider text-[#55555d] uppercase">
              Inventory
            </div>
            <div
              role="listbox"
              aria-label="Integrations"
              className="grid grid-cols-6 gap-1 sm:grid-cols-9"
            >
              {slots.map((it, i) =>
                it ? (
                  <button
                    key={it.name}
                    type="button"
                    role="option"
                    aria-selected={i === sel}
                    onClick={() => setSel(i)}
                    className={cn(
                      "px-slot relative flex size-12 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#22d68c] sm:size-14",
                      i === sel && "ring-[3px] ring-[#0c0c0e] ring-inset",
                    )}
                    title={it.name}
                  >
                    <Glyph icon={it.icon} className="size-6 sm:size-7" />
                    <span className="sr-only">{it.name}</span>
                  </button>
                ) : (
                  <span key={`empty-${i}`} aria-hidden className="px-slot size-12 sm:size-14" />
                ),
              )}
            </div>
          </div>

          <div className="px-card flex min-h-full flex-col">
            <div className="flex items-center gap-3 px-5 pt-5">
              <span className="flex size-11 shrink-0 items-center justify-center bg-[#ebebe6] shadow-[inset_2px_2px_0_0_#fff,inset_-2px_-2px_0_0_#b9b9b2]">
                <Glyph icon={item.icon} className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-pixel text-[18px] text-foreground">{item.name}</div>
              </div>
              <span
                className={cn(
                  "px-1.5 py-0.5 font-pixel text-[11px] uppercase",
                  KIND_TONE[item.kind],
                )}
              >
                {item.kind}
              </span>
            </div>
            <p className="px-5 pt-3 text-[14px] leading-relaxed text-muted-foreground">
              {item.body}
            </p>
            <pre className="mx-5 mt-auto mb-5 overflow-x-auto bg-[#f4f4f2] px-4 py-3.5 font-mono text-[12.5px] leading-[1.75] text-foreground shadow-[inset_0_0_0_1px_#e6e6e3]">
              {item.code}
            </pre>
          </div>
        </div>
      </Container>
    </section>
  );
}
