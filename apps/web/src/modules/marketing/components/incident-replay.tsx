"use client";

import {
  CheckIcon,
  CircleNotchIcon,
  GitPullRequestIcon,
  PaperPlaneTiltIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useState } from "react";
import { InlineArrow } from "@/components/common/inline-arrow";
import { LogoMark } from "@/components/common/logo";
import { cn } from "@/lib/utils";

interface Scenario {
  tab: string;
  source: string;
  env: string;
  stack: string;
  steps: { label: string; detail: ReactNode; at: string }[];
  file: string;
  minus: string;
  plus: string[];
  pr: number;
}

const SCENARIOS: Scenario[] = [
  {
    tab: "Checkout crash",
    source: "vercel",
    env: "production",
    stack: `TypeError: Reduce of empty array with no initial value
    at calcTotal (src/lib/cart.ts:18:27)
    at POST (src/app/api/checkout/route.ts:21:17)`,
    steps: [
      { label: "Caught", detail: "214 events grouped into HF-03K", at: "0.2s" },
      { label: "Read the code", detail: "cart.ts, route.ts, last 10 commits", at: "4.1s" },
      { label: "Root cause", detail: "reduce() has no initial value · 94%", at: "17.8s" },
      { label: "Patch validated", detail: "1 edit applies cleanly on main", at: "18.3s" },
      { label: "PR opened", detail: "#318 · hotfix/hf-03k-checkout", at: "22.6s" },
    ],
    file: "src/lib/cart.ts",
    minus: "  return items.reduce((sum, i) => sum + i.price * i.qty);",
    plus: ["  return items.reduce((sum, i) => sum + i.price * i.qty, 0);"],
    pr: 318,
  },
  {
    tab: "Webhook failure",
    source: "sentry",
    env: "production",
    stack: `TypeError: Cannot read properties of undefined (reading 'price')
    at handleInvoicePaid (src/lib/billing.ts:41:38)
    at POST (src/app/api/stripe/route.ts:9:3)`,
    steps: [
      { label: "Caught", detail: "12 events grouped into HF-04A", at: "0.3s" },
      { label: "Read the code", detail: "billing.ts + commit 7c1e9a", at: "3.8s" },
      { label: "Root cause", detail: "coupon invoices have no line items · 87%", at: "19.4s" },
      { label: "Patch validated", detail: "1 edit applies cleanly on main", at: "19.9s" },
      { label: "PR opened", detail: "#322 · hotfix/hf-04a-stripe", at: "24.1s" },
    ],
    file: "src/lib/billing.ts",
    minus: "  await markPaid(invoice.customer, invoice.lines.data[0].price.id);",
    plus: [
      "  const priceId = invoice.lines.data[0]?.price?.id;",
      "  if (!priceId) return;",
      "  await markPaid(invoice.customer, priceId);",
    ],
    pr: 322,
  },
  {
    tab: "Python worker",
    source: "docker",
    env: "worker",
    stack: `Traceback (most recent call last):
  File "app/jobs/report.py", line 52, in build
    total = row["amount"] * rate
KeyError: 'amount'`,
    steps: [
      {
        label: "Caught",
        detail: (
          <>
            piped from docker logs <InlineArrow /> HF-04F
          </>
        ),
        at: "0.1s",
      },
      { label: "Read the code", detail: "report.py + schema.sql", at: "3.2s" },
      { label: "Root cause", detail: "column renamed to amount_cents · 91%", at: "15.0s" },
      { label: "Patch validated", detail: "1 edit applies cleanly on main", at: "15.6s" },
      { label: "PR opened", detail: "#141 · hotfix/hf-04f-report", at: "19.2s" },
    ],
    file: "app/jobs/report.py",
    minus: '    total = row["amount"] * rate',
    plus: ['    total = row["amount_cents"] / 100 * rate'],
    pr: 141,
  },
];

const STEP_MS = 900;

/** Plays a real-looking incident from stack trace to pull request, then moves to the next one. */
export function IncidentReplay() {
  const [active, setActive] = useState(0);
  const [typed, setTyped] = useState(0);
  const [step, setStep] = useState(-1);
  const s = SCENARIOS[active]!;
  const typingDone = typed >= s.stack.length;
  const done = step >= s.steps.length;

  // biome-ignore lint/correctness/useExhaustiveDependencies: restart when the scenario changes
  useEffect(() => {
    setTyped(0);
    setStep(-1);
  }, [active]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `typed` re-arms the timer after every typing tick
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTyped(s.stack.length);
      setStep(s.steps.length);
      return;
    }
    let t: ReturnType<typeof setTimeout>;
    if (!typingDone) t = setTimeout(() => setTyped((n) => Math.min(s.stack.length, n + 3)), 14);
    else if (!done) t = setTimeout(() => setStep((n) => n + 1), step < 0 ? 300 : STEP_MS);
    else t = setTimeout(() => setActive((a) => (a + 1) % SCENARIOS.length), 4200);
    return () => clearTimeout(t);
  }, [typed, typingDone, done, step, s]);

  return (
    <div className="border border-border-strong bg-background">
      {/* window bar */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2 sm:h-11 sm:py-0">
        <LogoMark className="size-4" />
        <span className="text-[13px]">Incident replay</span>
        <div className="scrollbar-thin -mx-1 flex w-full gap-1 overflow-x-auto px-1 sm:mx-0 sm:ml-auto sm:w-auto sm:px-0">
          {SCENARIOS.map((sc, i) => (
            <button
              key={sc.tab}
              type="button"
              onClick={() => setActive(i)}
              className={cn(
                "h-7 shrink-0 whitespace-nowrap border px-2.5 text-xs transition-colors",
                i === active
                  ? "border-mint/50 bg-mint/10 text-mint"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {sc.tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-[1.05fr_1fr]">
        {/* left: incoming error */}
        <div className="min-w-0 border-b border-border p-5 md:border-r md:border-b-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-destructive" />
            Incoming from <span className="font-mono text-foreground">{s.source}</span>
            <span className="text-faint">· {s.env}</span>
          </div>
          <pre className="mt-4 h-[150px] overflow-hidden sm:h-[118px] whitespace-pre-wrap break-all font-mono text-[12.5px] leading-relaxed text-destructive/90">
            {s.stack.slice(0, typed)}
            {!typingDone && (
              <span className="inline-block h-3.5 w-1.5 translate-y-0.5 animate-pulse bg-destructive" />
            )}
          </pre>

          <div
            className={cn(
              "mt-4 border border-border transition-opacity duration-500 ease-(--ease-out)",
              done ? "opacity-100" : "opacity-0",
            )}
          >
            <div className="flex items-center justify-between border-b border-border px-3 py-2 font-mono text-[11.5px]">
              <span className="text-muted-foreground">{s.file}</span>
              <span>
                <span className="text-mint">+{s.plus.length}</span>{" "}
                <span className="text-destructive">−1</span>
              </span>
            </div>
            <div className="overflow-x-auto font-mono text-[12px] leading-[1.7]">
              <div className="whitespace-pre bg-destructive/[0.08] px-3 text-destructive">
                - {s.minus.trimStart()}
              </div>
              {s.plus.map((l) => (
                <div key={l} className="whitespace-pre bg-mint/[0.08] px-3 text-mint">
                  + {l.trimStart()}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* right: pipeline */}
        <div className="flex min-w-0 flex-col gap-4 p-5">
          <div className="text-xs text-muted-foreground">Hotfix pipeline</div>
          <ol className="mt-4 space-y-1">
            {s.steps.map((st, i) => {
              const state = i < step ? "done" : i === step ? "active" : "todo";
              return (
                <li
                  key={st.label}
                  className={cn(
                    "flex items-start gap-3 border px-3 py-2.5 transition-colors",
                    state === "todo" ? "border-transparent opacity-40" : "border-border bg-card",
                    state === "active" && "border-mint/40",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center",
                      state === "done"
                        ? "bg-mint text-primary-foreground"
                        : "border border-border-strong",
                    )}
                  >
                    {state === "done" && <CheckIcon className="size-2.5" weight="bold" />}
                    {state === "active" && (
                      <CircleNotchIcon className="size-3 animate-spin text-mint" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] text-foreground">{st.label}</div>
                    <div className="truncate text-xs text-muted-foreground">{st.detail}</div>
                  </div>
                  <span className="font-mono text-[11px] text-faint">
                    {state === "todo" ? "" : st.at}
                  </span>
                </li>
              );
            })}
          </ol>

          <div
            className={cn(
              "mt-auto flex items-center gap-3 border border-mint/40 bg-mint/[0.07] px-3 py-3 transition-[opacity,translate] duration-500 ease-(--ease-out)",
              done ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
            )}
          >
            <PaperPlaneTiltIcon className="size-4 shrink-0 text-mint" />
            <div className="min-w-0 flex-1 text-[13px]">
              Sent to Telegram · <span className="text-muted-foreground">PR #{s.pr} ready</span>
            </div>
            <span className="inline-flex h-7 items-center gap-1.5 bg-mint px-2.5 text-xs font-medium text-primary-foreground">
              <GitPullRequestIcon className="size-3.5" /> Merge
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
