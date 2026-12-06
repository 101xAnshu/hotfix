import { createHmac } from "node:crypto";
import { env } from "../../config/env";
import { safeEqual } from "../../lib/crypto";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";

/**
 * The small part of Dodo Payments' API Hotfix uses: subscription checkout, the customer portal
 * and cancelling. Plain fetch, no SDK. https://docs.dodopayments.com/api-reference
 */
const BASE = {
  test: "https://test.dodopayments.com",
  live: "https://live.dodopayments.com",
} as const;

async function dodo<T>(method: string, path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE[env.DODO_ENVIRONMENT]}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${env.DODO_API_KEY}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    logger.warn("dodo request failed", { path, err });
    throw new HttpError(502, "billing_unavailable", "The payment provider can't be reached");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    // Logged for the operator; people see a plain message.
    logger.warn("dodo request rejected", { path, status: res.status, body: text.slice(0, 500) });
    throw new HttpError(502, "billing_unavailable", "The payment provider refused the request", {
      upstreamStatus: res.status,
    });
  }
  return (await res.json()) as T;
}

export type Plan = "monthly" | "yearly";

export const productFor = (plan: Plan) =>
  plan === "monthly" ? env.DODO_PRODUCT_MONTHLY! : env.DODO_PRODUCT_YEARLY!;

export function planFor(productId: string | undefined): Plan | null {
  if (productId && productId === env.DODO_PRODUCT_MONTHLY) return "monthly";
  if (productId && productId === env.DODO_PRODUCT_YEARLY) return "yearly";
  return null;
}

export async function createCheckout(input: {
  plan: Plan;
  customer: { customer_id: string } | { email: string; name: string };
  workspaceId: string;
  returnUrl: string;
}): Promise<string> {
  const session = await dodo<{ session_id: string; checkout_url: string | null }>(
    "POST",
    "/checkouts",
    {
      product_cart: [{ product_id: productFor(input.plan), quantity: 1 }],
      customer: input.customer,
      return_url: input.returnUrl,
      metadata: { workspace_id: input.workspaceId },
    },
  );
  if (!session.checkout_url) throw new HttpError(502, "billing_unavailable", "No checkout link");
  return session.checkout_url;
}

export async function createPortalLink(customerId: string, returnUrl: string): Promise<string> {
  const query = new URLSearchParams({ return_url: returnUrl });
  const { link } = await dodo<{ link?: string }>(
    "POST",
    `/customers/${encodeURIComponent(customerId)}/customer-portal/session?${query}`,
  );
  if (!link) throw new HttpError(502, "billing_unavailable", "No billing portal link");
  return link;
}

export async function cancelSubscription(subscriptionId: string): Promise<void> {
  await dodo("PATCH", `/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    status: "cancelled",
    cancel_reason: "cancelled_by_customer",
  });
}

/**
 * Standard Webhooks signature check: HMAC-SHA256 over "id.timestamp.body" with the base64 key
 * after "whsec_", compared with each "v1,<base64>" in the header. Five minutes of clock skew.
 */
export function verifyWebhook(
  secret: string,
  headers: { id: string; timestamp: string; signature: string },
  rawBody: Buffer,
  now = Date.now(),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.`)
    .update(rawBody)
    .digest("base64");
  return signature
    .split(" ")
    .some((part) => part.startsWith("v1,") && safeEqual(part.slice(3), expected));
}

/** The parts of a Dodo webhook Hotfix reads. */
export interface DodoEvent {
  type: string;
  timestamp: string;
  data: {
    payload_type?: string;
    subscription_id?: string;
    status?: string;
    product_id?: string;
    next_billing_date?: string | null;
    cancel_at_next_billing_date?: boolean;
    customer?: { customer_id?: string; email?: string };
    metadata?: Record<string, unknown>;
  };
}
