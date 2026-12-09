import { prisma } from "@hotfix/db";
import type { PostHog } from "posthog-node";
import { env, isHosted } from "../config/env";
import { logger } from "./logger";

/**
 * Product analytics for the hosted instance: a handful of milestone events (sign-up, checkout,
 * subscription changes, setup and fix milestones) sent to PostHog from the server, so ad
 * blockers and page redirects can't lose them. A self-hosted Hotfix can't set POSTHOG_KEY (see
 * env.ts), so nothing here ever runs there.
 *
 * Properties are plain facts only: ids, counts, kinds and outcomes. Never code, error messages,
 * stack traces, repository names, emails or keys. Sending never throws and never blocks.
 */
let client: Promise<PostHog | null> | null = null;

function enabled(): boolean {
  return isHosted() && !!env.POSTHOG_KEY && env.NODE_ENV === "production";
}

function load(): Promise<PostHog | null> {
  if (!enabled()) return Promise.resolve(null);
  client ??= import("posthog-node")
    .then(
      ({ PostHog }) =>
        new PostHog(env.POSTHOG_KEY!, {
          host: env.POSTHOG_HOST,
          flushAt: 20,
          flushInterval: 10_000,
          // Server events carry the server's address, not a visitor's: skip the lookup.
          disableGeoip: true,
        }),
    )
    .catch((err) => {
      logger.warn("analytics unavailable", { err });
      return null;
    });
  return client;
}

type Props = Record<string, string | number | boolean | null>;

/** An event for a signed-in user. */
export function capture(userId: string, event: string, properties: Props = {}): void {
  if (!enabled()) return;
  void load()
    .then((ph) => ph?.capture({ distinctId: userId, event, properties }))
    .catch(() => {});
}

/**
 * An event about a workspace, from webhooks and background jobs that have no signed-in user:
 * credited to the workspace's earliest owner, with the workspace id as a property.
 */
export function captureForWorkspace(workspaceId: string, event: string, properties: Props = {}) {
  if (!enabled()) return;
  void prisma.membership
    .findFirst({
      where: { workspaceId, role: "owner" },
      orderBy: { createdAt: "asc" },
      select: { userId: true },
    })
    .then((m) =>
      capture(m?.userId ?? `workspace:${workspaceId}`, event, {
        ...properties,
        workspace_id: workspaceId,
      }),
    )
    .catch(() => {});
}

/** An event about an incident, credited like `captureForWorkspace`. */
export function captureForIncident(incidentId: string, event: string, properties: Props = {}) {
  if (!enabled()) return;
  void prisma.incident
    .findUnique({ where: { id: incidentId }, select: { workspaceId: true } })
    .then((i) => i && captureForWorkspace(i.workspaceId, event, properties))
    .catch(() => {});
}

/** An event about the workspace that holds a Polar subscription, if any does. */
export function captureForSubscription(
  subscriptionId: string,
  event: string,
  properties: Props = {},
) {
  if (!enabled()) return;
  void prisma.workspace
    .findUnique({ where: { subscriptionId }, select: { id: true } })
    .then((w) => w && captureForWorkspace(w.id, event, properties))
    .catch(() => {});
}

/**
 * `first_incident` for a workspace's first real incident. The Connect page's sample errors don't
 * count, so a workspace that tried the sample still reports when production first breaks.
 */
export function captureFirstIncident(
  workspaceId: string,
  incident: { id: string; fingerprint: string },
  source: string,
) {
  if (!enabled() || incident.fingerprint.startsWith("sample:")) return;
  void prisma.incident
    .count({
      where: {
        workspaceId,
        id: { not: incident.id },
        NOT: { fingerprint: { startsWith: "sample:" } },
      },
    })
    .then((others) => {
      if (others === 0) captureForWorkspace(workspaceId, "first_incident", { source });
    })
    .catch(() => {});
}

/** Sends what's queued. Called on shutdown so a deploy doesn't drop events. */
export async function shutdownAnalytics(): Promise<void> {
  if (!client) return;
  const ph = await client;
  await ph?.shutdown(5_000).catch(() => {});
}
