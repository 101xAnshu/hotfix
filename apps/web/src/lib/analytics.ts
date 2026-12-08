"use client";

import type { PostHog } from "posthog-js";
import { HOSTED } from "@/lib/hosted";
import { safeRoute } from "@/lib/report-issue";

/**
 * Product analytics for the hosted instance only. A self-hosted build has no NEXT_PUBLIC_HOSTED,
 * so the checks below fold to constants at build time and neither posthog-js nor a key is
 * bundled: a self-hosted Hotfix still sends nothing anywhere.
 *
 * What it records: page views (route words only, see `scrub`) and the few named events passed to
 * `track`. No autocapture, replay, heatmaps, surveys or flags. State lives in page memory, so
 * there are no analytics cookies or storage; only an opt-out choice is saved, in localStorage.
 */
// Spelled out instead of using HOSTED so the bundler sees a constant and drops posthog-js
// and the key from self-hosted builds.
const KEY =
  process.env.NEXT_PUBLIC_HOSTED === "true" ? (process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "") : "";
const HOST =
  process.env.NEXT_PUBLIC_HOSTED === "true"
    ? process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com"
    : "";
export const ANALYTICS_ENABLED = HOSTED && KEY.length > 0;

let client: Promise<PostHog | null> | null = null;

/** Rewrites URLs to route words, so IDs and the signed tokens in /a/<token> never leave. */
function scrubUrl(value: unknown): unknown {
  if (typeof value !== "string" || !value) return value;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return url.origin;
    return `${url.origin}${safeRoute(url.pathname)}`;
  } catch {
    return undefined;
  }
}

function load(): Promise<PostHog | null> {
  if (process.env.NEXT_PUBLIC_HOSTED !== "true") return Promise.resolve(null);
  if (!ANALYTICS_ENABLED || typeof window === "undefined") return Promise.resolve(null);
  client ??= import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(KEY, {
        api_host: HOST,
        ui_host: "https://eu.posthog.com",
        defaults: "2026-08-30",
        persistence: "memory",
        opt_out_capturing_persistence_type: "localStorage",
        person_profiles: "identified_only",
        capture_pageview: "history_change",
        capture_pageleave: false,
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        save_referrer: false,
        disable_capture_url_hashes: true,
        before_send: (event) => {
          if (!event) return null;
          // One-click action links carry a signed token in the path; keep them out entirely.
          if (window.location.pathname.startsWith("/a/")) return null;
          const p = event.properties;
          for (const key of ["$current_url", "$pathname", "$referrer", "$prev_pageview_pathname"])
            if (key in p)
              p[key] = key.endsWith("pathname") ? safeRoute(String(p[key])) : scrubUrl(p[key]);
          return event;
        },
      });
      return posthog;
    })
    .catch(() => null);
  return client;
}

/** Starts analytics on the first page load. A no-op outside the hosted build. */
export function startAnalytics() {
  void load();
}

/** A named product event. Properties must be plain facts, never code, messages, keys or names. */
export function track(event: string, properties?: Record<string, string | number | boolean>) {
  void load().then((ph) => ph?.capture(event, properties));
}

/** Ties this page's events to the signed-in account id (no email, name or avatar). */
export function identify(userId: string) {
  void load().then((ph) => {
    if (ph && ph.get_distinct_id() !== userId) ph.identify(userId);
  });
}

/** On sign-out and account deletion. */
export function resetAnalytics() {
  void load().then((ph) => ph?.reset());
}

export async function analyticsOptedOut(): Promise<boolean> {
  const ph = await load();
  return ph ? ph.has_opted_out_capturing() : false;
}

export async function setAnalyticsOptOut(optOut: boolean) {
  const ph = await load();
  if (!ph) return;
  if (optOut) ph.opt_out_capturing();
  else ph.opt_in_capturing();
}
