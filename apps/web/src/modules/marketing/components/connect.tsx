"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { PixelEdge } from "./iso/pixels";
import { Container, Cta, SectionHead } from "./ui";

const URL = "$HOTFIX/ingest/<key>";

const SOURCES = [
  {
    name: "Vercel",
    blurb: "Add a log drain. Runtime errors from every deployment stream in.",
    file: "vercel · log drain",
    code: `# Project → Settings → Log Drains → Add
Endpoint   ${URL}/vercel
Sources    Functions, Edge
Format     JSON`,
  },
  {
    name: "Sentry",
    blurb: "Keep Sentry. Point an internal integration's webhook at Hotfix.",
    file: "sentry · webhook",
    code: `# Settings → Developer Settings → Internal Integration
Webhook URL   ${URL}/sentry
Alert rule    "A new issue is created"
              → send a notification via Hotfix`,
  },
  {
    name: "Docker & k8s",
    blurb: "Pipe any log stream through the CLI. Stack traces are picked out for you.",
    file: "terminal",
    code: `docker logs -f my-api 2>&1 | npx hotfix pipe
kubectl logs -f deploy/api | npx hotfix pipe
journalctl -fu api       | npx hotfix pipe`,
  },
  {
    name: "Local CLI",
    blurb: "Wrap your dev server. Crashes on localhost become patches as you code.",
    file: "terminal",
    code: `npx hotfix init --url $HOTFIX --key <key>

npx hotfix run -- npm run dev
npx hotfix run --fix-with claude -- bun dev`,
  },
  {
    name: "HTTP",
    blurb: "Anything else: POST a message and a stack trace.",
    file: "curl",
    code: `curl -X POST ${URL}/events \\
  -H 'content-type: application/json' \\
  -d '{"message":"Payment failed",
       "stack":"Error: Payment failed\\n  at charge (src/billing.ts:88:11)",
       "environment":"production"}'`,
  },
];

export function Connect() {
  const [active, setActive] = useState(0);
  const s = SOURCES[active]!;
  return (
    <section id="connect" className="bg-white">
      <PixelEdge color="#f4f4f2" seed={30} />
      <div className="bg-[#f4f4f2] py-24">
        <Container className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div>
            <SectionHead
              align="left"
              eyebrow="Integrations"
              title="Wired up before your coffee cools."
              body="Pick where your errors already go. Each source takes about a minute."
            />
            <div className="mt-9 flex flex-col" role="tablist" aria-label="Error sources">
              {SOURCES.map((src, i) => (
                <button
                  key={src.name}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  onClick={() => setActive(i)}
                  className={cn(
                    "group flex items-start gap-3 py-2.5 text-left transition-colors",
                    i === active ? "text-foreground" : "text-faint hover:text-muted-foreground",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-[7px] size-2 shrink-0 transition-colors",
                      i === active ? "bg-[#22d68c]" : "bg-[#d4d4d0]",
                    )}
                  />
                  <span>
                    <span className="block text-[15px] font-medium tracking-[-0.01em]">
                      {src.name}
                    </span>
                    {i === active && (
                      <span className="mt-1 block max-w-[340px] text-[13.5px] leading-relaxed text-muted-foreground">
                        {src.blurb}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-8">
              <Cta href="/signup" arrow>
                Connect a source
              </Cta>
            </div>
          </div>

          <div className="ink shadow-[0_40px_80px_-40px_rgb(0_0_0/0.45)]">
            <div className="flex h-11 items-center gap-2 border-b border-border px-4">
              <span className="size-2.5 bg-[#ff5a47]" />
              <span className="size-2.5 bg-[#ffb53a]" />
              <span className="size-2.5 bg-[#3eeba3]" />
              <span className="ml-auto font-pixel text-[11px] tracking-wider text-faint uppercase">
                {s.file}
              </span>
            </div>
            <pre className="min-h-[200px] overflow-x-auto p-5 font-mono text-[12.5px] leading-[1.8] text-muted-foreground">
              {s.code.split("\n").map((line, i) => (
                <div key={i} className="flex gap-5">
                  <span className="w-4 shrink-0 text-right text-faint/60 select-none">{i + 1}</span>
                  <span
                    className={cn(
                      line.trimStart().startsWith("#") && "text-faint",
                      /npx|docker|kubectl|journalctl|curl/.test(line.slice(0, 12)) &&
                        "text-foreground",
                    )}
                  >
                    {line || " "}
                  </span>
                </div>
              ))}
            </pre>
            <div className="flex items-center gap-2.5 border-t border-border px-5 py-3.5 text-[12.5px] text-muted-foreground">
              <span className="relative flex size-2">
                <span className="absolute inset-0 animate-ping bg-[#3eeba3] opacity-60 motion-reduce:hidden" />
                <span className="relative size-2 bg-[#3eeba3]" />
              </span>
              Listening for the first event from {s.name.split(" ")[0]}…
            </div>
          </div>
        </Container>
      </div>
      <PixelEdge color="#f4f4f2" seed={31} flip />
    </section>
  );
}
