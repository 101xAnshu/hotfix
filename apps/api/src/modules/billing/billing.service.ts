import { prisma, type Workspace } from "@hotfix/db";
import { type BillingDTO, HOSTED_PRICES } from "@hotfix/shared";
import { appUrl, billingEnabled, isHosted } from "../../config/env";
import { conflict, forbidden, HttpError, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import {
  createCheckout,
  createPortalLink,
  type Plan,
  type PolarEvent,
  planFor,
  revokeSubscription,
} from "./polar";

/** Lapsed workspaces keep their data this long, so resubscribing picks up where they left off. */
export const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type BillingFields = Pick<Workspace, "subscriptionStatus" | "currentPeriodEnd">;

/**
 * How long an "active" subscription keeps access past the end of its period when no renewal
 * arrives. Polar moves it on (renewed, past_due or canceled) within hours, so this only matters
 * if webhooks stop reaching us.
 */
const RENEWAL_SLACK_MS = 7 * DAY_MS;

/**
 * Whether a workspace may use Hotfix. Always true when self-hosted. A hosted workspace needs an
 * active Polar subscription, so a hosted instance without billing set up gives no access.
 * Polar keeps a subscription "active" until a scheduled cancellation takes effect at the end of
 * the period; every other status (past_due, canceled, unpaid, paused...) has no access.
 */
export function hasAccess(w: BillingFields, now = new Date()): boolean {
  if (!isHosted()) return true;
  if (w.subscriptionStatus !== "active") return false;
  return !w.currentPeriodEnd || w.currentPeriodEnd.getTime() + RENEWAL_SLACK_MS > now.getTime();
}

// Ingest, the worker and the poller ask on every event; the answer changes rarely.
const cache = new Map<string, { access: boolean; until: number }>();
const CACHE_MS = 30_000;

export async function workspaceHasAccess(workspaceId: string): Promise<boolean> {
  if (!isHosted()) return true;
  const hit = cache.get(workspaceId);
  if (hit && hit.until > Date.now()) return hit.access;
  const w = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { subscriptionStatus: true, currentPeriodEnd: true },
  });
  return remember(workspaceId, !!w && hasAccess(w));
}

function remember(workspaceId: string, access: boolean): boolean {
  if (cache.size > 10_000) cache.clear();
  cache.set(workspaceId, { access, until: Date.now() + CACHE_MS });
  return access;
}

export const forgetAccess = (workspaceId: string) => cache.delete(workspaceId);

export const subscriptionRequired = () =>
  new HttpError(
    402,
    "subscription_required",
    "This workspace needs a subscription. Pick a plan on the Billing page.",
  );

export async function assertSubscribed(workspaceId: string): Promise<void> {
  if (!(await workspaceHasAccess(workspaceId))) throw subscriptionRequired();
}

async function membership(workspaceId: string, userId: string) {
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
    include: { workspace: true, user: true },
  });
  if (!m) throw notFound("Workspace");
  return m;
}

export async function billingState(workspaceId: string, userId: string): Promise<BillingDTO> {
  const { workspace: w, role } = await membership(workspaceId, userId);
  // Fresh from the database: refresh this process's cache too, so the app agrees right away.
  const access = remember(w.id, hasAccess(w));
  return {
    enabled: billingEnabled(),
    hasAccess: access,
    status: w.subscriptionStatus,
    plan: (w.subscriptionPlan as Plan | null) ?? null,
    currentPeriodEnd: w.currentPeriodEnd?.toISOString() ?? null,
    cancelAtPeriodEnd: w.cancelAtPeriodEnd,
    canManage: !!w.billingCustomerId,
    isOwner: role === "owner",
    deleteAfter:
      !access && w.lapsedAt && !w.dataClearedAt
        ? new Date(w.lapsedAt.getTime() + RETENTION_DAYS * DAY_MS).toISOString()
        : null,
    dataDeleted: !access && !!w.dataClearedAt,
    prices: HOSTED_PRICES,
  };
}

function requireBilling() {
  if (!billingEnabled()) throw notFound("Billing");
}

export async function startCheckout(workspaceId: string, userId: string): Promise<string> {
  requireBilling();
  const { workspace: w, role, user } = await membership(workspaceId, userId);
  if (role !== "owner") throw forbidden("Only the workspace owner can subscribe");
  if (w.subscriptionStatus === "active")
    throw conflict(
      "This workspace already has a subscription. Use Manage billing to change or resume it.",
    );
  return createCheckout({
    workspaceId,
    email: user.email,
    name: user.name || user.email,
    successUrl: `${appUrl}/billing?checkout=done`,
    returnUrl: `${appUrl}/billing`,
  });
}

export async function portalLink(workspaceId: string, userId: string): Promise<string> {
  requireBilling();
  const { workspace: w, role } = await membership(workspaceId, userId);
  if (role !== "owner") throw forbidden("Only the workspace owner can manage billing");
  if (!w.billingCustomerId) throw conflict("This workspace has no billing account yet");
  return createPortalLink(w.id, `${appUrl}/billing`);
}

type Match = { id: string; via: "customer" | "subscription" };

/**
 * The workspace a subscription event is about. Checkout makes the workspace id the Polar
 * customer's external id (and puts it in the metadata), so that decides; if that workspace is
 * gone, nothing matches. Then the subscription and customer ids already stored on a workspace.
 */
async function workspaceFor(d: PolarEvent["data"]): Promise<Match | null> {
  const named = d.customer?.external_id ?? d.metadata?.workspace_id;
  if (typeof named === "string" && named) {
    const w = await prisma.workspace.findUnique({ where: { id: named } });
    return w ? { id: w.id, via: "customer" } : null;
  }
  if (d.id) {
    const w = await prisma.workspace.findUnique({ where: { subscriptionId: d.id } });
    if (w) return { id: w.id, via: "subscription" };
  }
  const customerId = d.customer_id ?? d.customer?.id;
  if (customerId) {
    const w = await prisma.workspace.findFirst({
      where: { billingCustomerId: customerId },
      orderBy: { createdAt: "asc" },
    });
    if (w) return { id: w.id, via: "customer" };
  }
  return null;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Applies one verified webhook delivery. Each webhook-id is applied once. Only subscription
 * events change anything; they all carry the whole subscription, so the latest state wins. The
 * workspace row is locked and read again inside the transaction, so two deliveries for it apply
 * one after the other, and a state older than the last one applied is recorded but changes
 * nothing (Polar doesn't promise order). Returns what happened, for the log.
 */
export async function applyWebhook(
  webhookId: string,
  event: PolarEvent,
): Promise<"applied" | "duplicate" | "ignored"> {
  const d = event.data ?? {};
  const isSubscription = event.type.startsWith("subscription.") && !!d.id && !!d.status;
  const match = isSubscription ? await workspaceFor(d) : null;
  if (isSubscription && !match)
    logger.warn("billing event for an unknown workspace", {
      type: event.type,
      subscriptionId: d.id,
    });

  const result = await prisma.$transaction(async (tx) => {
    const inserted = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO "BillingEvent" (id, type, "workspaceId")
      VALUES (${webhookId}, ${event.type}, ${match?.id ?? null})
      ON CONFLICT (id) DO NOTHING RETURNING id`;
    if (inserted.length === 0) return "duplicate" as const;
    if (!match) return "ignored" as const;
    await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${match.id} FOR UPDATE`;
    const w = await tx.workspace.findUnique({ where: { id: match.id } });
    const at = parseDate(d.modified_at) ?? parseDate(event.timestamp);
    if (!w || !at) return "ignored" as const;
    if (w.subscriptionEventAt && at < w.subscriptionEventAt) return "ignored" as const;
    const now = new Date();
    const paidNow = hasAccess(w, now);
    // Another subscription can't replace one that's paid up, except a new active one bought
    // through this workspace's own checkout.
    if (
      w.subscriptionId &&
      d.id !== w.subscriptionId &&
      paidNow &&
      !(match.via === "customer" && d.status === "active")
    )
      return "ignored" as const;
    const next = {
      subscriptionStatus: d.status ?? w.subscriptionStatus,
      currentPeriodEnd: parseDate(d.current_period_end) ?? w.currentPeriodEnd,
    };
    const access = hasAccess(next, now);
    await tx.workspace.update({
      where: { id: w.id },
      data: {
        ...next,
        subscriptionId: d.id ?? w.subscriptionId,
        billingCustomerId: d.customer_id ?? d.customer?.id ?? w.billingCustomerId,
        subscriptionPlan: planFor(d.product_id) ?? w.subscriptionPlan,
        cancelAtPeriodEnd: d.cancel_at_period_end ?? false,
        subscriptionEventAt: at,
        subscribedAt: w.subscribedAt ?? (access ? now : null),
        // Only a workspace that paid can lapse; a failed first checkout just stays unpaid.
        lapsedAt: access ? null : (w.lapsedAt ?? (paidNow || w.subscribedAt ? now : null)),
        dataClearedAt: access ? null : w.dataClearedAt,
      },
    });
    return "applied" as const;
  });
  if (match) forgetAccess(match.id);
  return result;
}

/** Statuses Polar won't bill again. */
const ENDED = new Set(["canceled", "incomplete_expired", "unpaid", "trial_ended"]);

/** Best effort, when the workspace is being deleted with its account. */
export async function cancelForDeletedWorkspace(
  w: Pick<Workspace, "id" | "subscriptionId" | "subscriptionStatus">,
  pause = (ms: number) => Bun.sleep(ms),
) {
  if (!billingEnabled() || !w.subscriptionId) return;
  if (ENDED.has(w.subscriptionStatus ?? "")) return;
  for (let attempt = 1; ; attempt++) {
    try {
      await revokeSubscription(w.subscriptionId);
      return;
    } catch (err) {
      const upstream = ((err as HttpError).details as { upstreamStatus?: number } | undefined)
        ?.upstreamStatus;
      // Already gone or already cancelled: nothing left to charge, so go on (and log it).
      if (upstream === 404 || upstream === 409 || upstream === 422) {
        logger.error(
          "could not cancel the subscription of a deleted workspace; check it in Polar",
          {
            workspaceId: w.id,
            subscriptionId: w.subscriptionId,
            err,
          },
        );
        return;
      }
      // Anything else (down, rate limited, a bad API key) could leave the card being charged,
      // so stop. Only timeouts, rate limits and server errors are worth another try.
      const transient = !upstream || upstream === 408 || upstream === 429 || upstream >= 500;
      if (!transient || attempt >= 3)
        throw new HttpError(
          502,
          "billing_unavailable",
          "Couldn't cancel your subscription with the payment provider, so nothing was deleted. Try again in a few minutes.",
        );
      await pause(attempt * 1000);
    }
  }
}
