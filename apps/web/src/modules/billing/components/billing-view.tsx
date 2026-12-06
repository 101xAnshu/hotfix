"use client";

import type { BillingDTO } from "@hotfix/shared";
import { ArrowRightIcon, CheckIcon, CreditCardIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { DOCS_URL } from "@/modules/marketing/constants";
import { SettingsCard } from "@/modules/settings/components/settings-card";
import { useBilling, useCheckout, usePortal } from "../hooks/use-billing";

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";
/** How long to wait for Dodo's webhook after checkout before offering the plans again. */
const CONFIRM_MS = 90_000;

/** True for the first CONFIRM_MS after `start` turns true. */
function useConfirming(start: boolean): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!start) return;
    const t = setTimeout(() => setDone(true), CONFIRM_MS);
    return () => clearTimeout(t);
  }, [start]);
  return start && !done;
}

const date = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

const STATUS_TEXT: Record<string, string> = {
  on_hold: "The last payment failed. Update your card to keep access.",
  past_due: "The last payment failed. Update your card to keep access.",
  paused: "Paused.",
  cancelled: "Cancelled.",
  failed: "The first payment didn't go through.",
  expired: "Ended.",
};

const INCLUDED = [
  "Diagnoses, reproductions and fix PRs on up to 10 projects",
  "Telegram, Slack, Discord, PagerDuty and webhook alerts",
  "Your own model and E2B keys, billed to you by those providers",
];

function Plans({ billing }: { billing: BillingDTO }) {
  const checkout = useCheckout();
  const { monthly, yearly } = billing.prices;
  const saving = Math.round((1 - yearly / (monthly * 12)) * 100);
  const plans = [
    { key: "monthly", price: monthly, per: "month", note: "Cancel any time" },
    { key: "yearly", price: yearly, per: "year", note: `Save ${saving}% over monthly` },
  ] as const;
  return (
    <SettingsCard
      title="Choose a plan"
      description="One subscription covers your workspace. Your keys stay yours: model tokens and sandbox time are billed by those providers."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {plans.map((p) => (
          <div
            key={p.key}
            className={cn(
              "grid gap-3 rounded-lg p-4 shadow-[0_0_0_1px_rgb(255_255_255/0.08)]",
              p.key === "yearly" && "shadow-[0_0_0_1px_var(--color-mint)]",
            )}
          >
            <div>
              <div className="text-sm text-muted-foreground capitalize">{p.key}</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                ${p.price}
                <span className="text-sm font-normal text-muted-foreground"> / {p.per}</span>
              </div>
              <div className="t-12 mt-1 text-faint">{p.note}</div>
            </div>
            <Button
              disabled={!billing.isOwner || checkout.isPending}
              variant={p.key === "yearly" ? "default" : "outline"}
              onClick={() => checkout.mutate({ plan: p.key })}
            >
              {checkout.isPending && checkout.variables?.plan === p.key ? (
                <Spinner />
              ) : (
                <CreditCardIcon />
              )}{" "}
              Subscribe {p.key}
            </Button>
          </div>
        ))}
      </div>
      <ul className="t-13 mt-5 grid gap-1.5 text-muted-foreground">
        {INCLUDED.map((line) => (
          <li key={line} className="flex items-start gap-2">
            <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-mint" /> {line}
          </li>
        ))}
      </ul>
      {!billing.isOwner && (
        <p className="t-13 mt-4 text-warning">Only the workspace owner can subscribe.</p>
      )}
      {checkout.isError && (
        <Alert variant="destructive" className="mt-4">
          <AlertDescription>{errorMessage(checkout.error)}</AlertDescription>
        </Alert>
      )}
      <p className="t-13 mt-5 text-muted-foreground">
        Rather not pay?{" "}
        <a href={DOCS_URL} className="text-mint hover:underline">
          Run Hotfix on your own server
        </a>{" "}
        for free. It's open source. To leave instead,{" "}
        <Link href="/settings?tab=account" className="text-mint hover:underline">
          sign out or delete your account
        </Link>
        .
      </p>
    </SettingsCard>
  );
}

function Current({ billing }: { billing: BillingDTO }) {
  const portal = usePortal();
  const end = billing.currentPeriodEnd ? date(billing.currentPeriodEnd) : null;
  const line =
    billing.status === "active" && !billing.cancelAtPeriodEnd
      ? end && `Renews on ${end}.`
      : end && `Access until ${end}.`;
  return (
    <SettingsCard
      title={`Hotfix ${billing.plan ?? ""}`.trim()}
      description={[STATUS_TEXT[billing.status ?? ""], line].filter(Boolean).join(" ")}
      badge={billing.hasAccess ? "Active" : "Inactive"}
      ok={billing.hasAccess}
      warn={billing.status === "on_hold" || billing.status === "past_due"}
    >
      <div className="flex flex-wrap gap-3">
        {billing.canManage && billing.isOwner && (
          <Button variant="outline" disabled={portal.isPending} onClick={() => portal.mutate()}>
            {portal.isPending ? <Spinner /> : <CreditCardIcon />} Manage billing
          </Button>
        )}
        {billing.hasAccess && (
          <Button asChild variant="ghost">
            <Link href="/onboarding">
              Set up Hotfix <ArrowRightIcon />
            </Link>
          </Button>
        )}
      </div>
      <p className="t-13 mt-4 text-muted-foreground">
        Change plans, update your card, download invoices or cancel in Manage billing.
      </p>
    </SettingsCard>
  );
}

export function BillingView() {
  const params = useSearchParams();
  const returning = params.get("checkout") === "done";
  const billing = useBilling(returning);
  const b = billing.data;
  const waiting = returning && !!b && !b.hasAccess;
  // While the payment webhook is on its way, hide the plans so nobody pays twice.
  const confirming = useConfirming(waiting);

  return (
    <>
      <PageHeader narrow title="Billing" description="Your plan on this Hotfix instance." />
      <PageBody narrow>
        <div className="grid gap-6">
          {billing.isPending ? (
            <Skeleton className="h-48" />
          ) : billing.isError ? (
            <p className="t-13 text-warning">{errorMessage(billing.error)}</p>
          ) : !b?.enabled ? (
            <SettingsCard
              title="No billing here"
              description="This Hotfix instance doesn't charge for anything. Everything is included."
            >
              <Button asChild variant="outline">
                <Link href="/overview">Back to Hotfix</Link>
              </Button>
            </SettingsCard>
          ) : (
            <>
              {confirming && (
                <Alert>
                  <AlertDescription className="flex items-center gap-2">
                    <Spinner className="size-3" /> Confirming your payment. This takes a few
                    seconds.
                  </AlertDescription>
                </Alert>
              )}
              {waiting && !confirming && (
                <Alert>
                  <AlertDescription>
                    Your payment hasn't been confirmed yet. If you were charged, it shows up here
                    within a few minutes; don't pay again.
                    {CONTACT && ` If it doesn't, write to ${CONTACT}.`}
                  </AlertDescription>
                </Alert>
              )}
              {b.deleteAfter && (
                <Alert variant="destructive">
                  <AlertDescription>
                    Your subscription ended. This workspace's projects, incidents and keys are
                    deleted on {date(b.deleteAfter)} unless you subscribe again.
                  </AlertDescription>
                </Alert>
              )}
              {b.dataDeleted && (
                <Alert>
                  <AlertDescription>
                    Your subscription ended more than 30 days ago, so this workspace's projects,
                    incidents and keys were deleted. Subscribe to start again.
                  </AlertDescription>
                </Alert>
              )}
              {b.status && <Current billing={b} />}
              {!b.hasAccess && !confirming && <Plans billing={b} />}
            </>
          )}
        </div>
      </PageBody>
    </>
  );
}
