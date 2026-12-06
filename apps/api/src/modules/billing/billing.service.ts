import { prisma, type Workspace } from "@hotfix/db";
import { type BillingDTO, HOSTED_PRICES } from "@hotfix/shared";
import { appUrl, billingEnabled } from "../../config/env";
import { conflict, forbidden, HttpError, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import {
  cancelSubscription,
  createCheckout,
  createPortalLink,
  type DodoEvent,
  type Plan,
  planFor,
} from "./dodo";

/** Lapsed workspaces keep their data this long, so resubscribing picks up where they left off. */
export const RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type BillingFields = Pick<Workspace, "subscriptionStatus" | "currentPeriodEnd">;

// Paid until the period ends even after cancelling, or while a failed renewal is retried.
const PAID_UNTIL_PERIOD_END = new Set(["cancelled", "on_hold", "past_due"]);

/** Whether a workspace may use Hotfix. Always true when billing is off (self-hosted). */
export function hasAccess(w: BillingFields, now = new Date()): boolean {
  if (!billingEnabled()) return true;
  if (w.subscriptionStatus === "active") return true;
  return (
    !!w.subscriptionStatus &&
    PAID_UNTIL_PERIOD_END.has(w.subscriptionStatus) &&
    !!w.currentPeriodEnd &&
    w.currentPeriodEnd > now
  );
}

// Ingest, the worker and the poller ask on every event; the answer changes rarely.
const cache = new Map<string, { access: boolean; until: number }>();
const CACHE_MS = 30_000;

export async function workspaceHasAccess(workspaceId: string): Promise<boolean> {
  if (!billingEnabled()) return true;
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
    canManage: !!w.dodoCustomerId,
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

export async function startCheckout(
  workspaceId: string,
  userId: string,
  plan: Plan,
): Promise<string> {
  requireBilling();
  const { workspace: w, role, user } = await membership(workspaceId, userId);
  if (role !== "owner") throw forbidden("Only the workspace owner can subscribe");
  if (w.subscriptionStatus === "active" && !w.cancelAtPeriodEnd)
    throw conflict("This workspace is already subscribed. Use Manage billing to change plans.");
  return createCheckout({
    plan,
    customer: w.dodoCustomerId
      ? { customer_id: w.dodoCustomerId }
      : { email: user.email, name: user.name || user.email },
    workspaceId,
    returnUrl: `${appUrl}/billing?checkout=done`,
  });
}

export async function portalLink(workspaceId: string, userId: string): Promise<string> {
  requireBilling();
  const { workspace: w, role } = await membership(workspaceId, userId);
  if (role !== "owner") throw forbidden("Only the workspace owner can manage billing");
  if (!w.dodoCustomerId) throw conflict("This workspace has no billing account yet");
  return createPortalLink(w.dodoCustomerId, `${appUrl}/billing`);
}

const STATUS_BY_EVENT: Record<string, string> = {
  "subscription.active": "active",
  "subscription.renewed": "active",
  "subscription.unpaused": "active",
  "subscription.on_hold": "on_hold",
  "subscription.paused": "paused",
  "subscription.past_due": "past_due",
  "subscription.cancelled": "cancelled",
  "subscription.failed": "failed",
  "subscription.expired": "expired",
};

type Match = { id: string; via: "metadata" | "subscription" | "customer" | "email" };

/**
 * The workspace a subscription event is about. Checkout metadata decides when present (and if
 * that workspace is gone, nothing matches). Then the subscription and customer ids already on
 * a workspace. Last, for activations only, the owner's email, and only onto a workspace that
 * isn't paid up, so a stranger checking out with someone's email can't take over their billing.
 */
async function workspaceFor(d: DodoEvent["data"], status: string | null): Promise<Match | null> {
  const fromMetadata = d.metadata?.workspace_id;
  if (typeof fromMetadata === "string") {
    const w = await prisma.workspace.findUnique({ where: { id: fromMetadata } });
    return w ? { id: w.id, via: "metadata" } : null;
  }
  if (d.subscription_id) {
    const w = await prisma.workspace.findUnique({ where: { subscriptionId: d.subscription_id } });
    if (w) return { id: w.id, via: "subscription" };
  }
  if (d.customer?.customer_id) {
    const w = await prisma.workspace.findFirst({
      where: { dodoCustomerId: d.customer.customer_id },
      orderBy: { createdAt: "asc" },
    });
    if (w) return { id: w.id, via: "customer" };
  }
  if (status === "active" && d.customer?.email) {
    const owned = await prisma.membership.findMany({
      where: { role: "owner", user: { email: { equals: d.customer.email, mode: "insensitive" } } },
      orderBy: { createdAt: "asc" },
      include: { workspace: true },
    });
    const unpaid = owned.find((m) => !hasAccess(m.workspace));
    if (unpaid) return { id: unpaid.workspaceId, via: "email" };
  }
  return null;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Applies one verified webhook delivery. Each webhook-id is applied once. The workspace row is
 * locked and read again inside the transaction, so two deliveries for it apply one after the
 * other, and an event older than the last one applied is recorded but changes nothing (Dodo
 * doesn't promise order). Returns what happened, for the log.
 */
export async function applyWebhook(
  webhookId: string,
  event: DodoEvent,
): Promise<"applied" | "duplicate" | "ignored"> {
  const d = event.data ?? {};
  const status = d.status ?? STATUS_BY_EVENT[event.type] ?? null;
  const match = event.type.startsWith("subscription.") ? await workspaceFor(d, status) : null;
  if (event.type.startsWith("subscription.") && !match)
    logger.warn("billing event for an unknown workspace", {
      type: event.type,
      subscriptionId: d.subscription_id,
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
    const at = parseDate(event.timestamp);
    if (!w || !at) return "ignored" as const;
    if (w.subscriptionEventAt && at < w.subscriptionEventAt) return "ignored" as const;
    const now = new Date();
    const paidNow = hasAccess(w, now);
    // Another subscription can't replace one that's paid up, except a new checkout made for
    // this workspace (resubscribing before a cancelled period ends).
    if (
      w.subscriptionId &&
      d.subscription_id &&
      d.subscription_id !== w.subscriptionId &&
      paidNow &&
      !(match.via === "metadata" && status === "active")
    )
      return "ignored" as const;
    const next = {
      subscriptionStatus: status ?? w.subscriptionStatus,
      currentPeriodEnd: parseDate(d.next_billing_date) ?? w.currentPeriodEnd,
    };
    const access = hasAccess(next, now);
    await tx.workspace.update({
      where: { id: w.id },
      data: {
        ...next,
        subscriptionId: d.subscription_id ?? w.subscriptionId,
        dodoCustomerId: d.customer?.customer_id ?? w.dodoCustomerId,
        subscriptionPlan: planFor(d.product_id) ?? w.subscriptionPlan,
        cancelAtPeriodEnd: d.cancel_at_next_billing_date ?? false,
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

/** Best effort, when the workspace is being deleted with its account. */
export async function cancelForDeletedWorkspace(
  w: Pick<Workspace, "id" | "subscriptionId" | "subscriptionStatus">,
  pause = (ms: number) => Bun.sleep(ms),
) {
  if (!billingEnabled() || !w.subscriptionId) return;
  if (["cancelled", "failed", "expired"].includes(w.subscriptionStatus ?? "")) return;
  for (let attempt = 1; ; attempt++) {
    try {
      await cancelSubscription(w.subscriptionId);
      return;
    } catch (err) {
      const upstream = ((err as HttpError).details as { upstreamStatus?: number } | undefined)
        ?.upstreamStatus;
      // Already gone or already cancelled: nothing left to charge, so go on (and log it).
      if (upstream === 404 || upstream === 409 || upstream === 422) {
        logger.error("could not cancel the subscription of a deleted workspace; check it in Dodo", {
          workspaceId: w.id,
          subscriptionId: w.subscriptionId,
          err,
        });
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
