import type { Analysis, Fix, Incident, Project } from "@hotfix/db";
import { formatShortId, truncate, type VerifiedEvidence } from "@hotfix/shared";
import { diffStats } from "@hotfix/shared/patch";
import { appUrl } from "../../config/env";
import { actionUrl } from "../actions/actions.service";
import type { NotifyKind } from "../jobs/queue";

export interface NotificationButton {
  label: string;
  /** Telegram callback (handled by the poller). */
  callback?: string;
  /** Plain link (PR, dashboard, signed action link). */
  url?: string;
  style?: "primary" | "danger";
}

/** Channel-agnostic notification, rendered by each sender. */
export interface NotificationMessage {
  kind: NotifyKind;
  emoji: string;
  heading: string;
  title: string;
  subtitle: string;
  sections: { label: string; text: string }[];
  footer: string | null;
  /** The actual change (trimmed unified diff), so people approve code, not a summary. */
  diff: string | null;
  buttons: NotificationButton[];
  incidentUrl: string;
  prUrl: string | null;
  color: number;
}

const HEADINGS: Record<NotifyKind, [string, string, number]> = {
  new: ["🔴", "New error", 0xef4444],
  regressed: ["♻️", "Regression", 0xf59e0b],
  diagnosed: ["🔍", "Root cause found", 0x3b82f6],
  pr_opened: ["🩹", "Fix ready to merge", 0x3eeba3],
  merged: ["✅", "Fix merged", 0x22c55e],
  failed: ["⚠️", "Couldn't auto-fix", 0xf59e0b],
  ci_failed: ["🧪", "Needs a human: CI failed", 0xef4444],
  verified: ["🛡️", "Fix verified", 0x22c55e],
  recurred: ["🔁", "The fix didn't hold", 0xef4444],
  resolved: ["✔︎", "Resolved", 0x22c55e],
  test: ["👋", "Hotfix is connected", 0x3eeba3],
};

export function buildMessage(input: {
  kind: NotifyKind;
  /** May be null only for `kind: "test"`. */
  incident: Incident;
  project: Project;
  analysis: Analysis | null;
  fix: Fix | null;
}): NotificationMessage {
  const { kind, incident, project, analysis, fix } = input;
  const unknownCi = kind === "pr_opened" && fix?.ciStatus === "unknown";
  const [emoji, heading, color] = HEADINGS[unknownCi ? "failed" : kind];
  if (kind === "test") {
    return {
      kind,
      emoji,
      heading,
      title: "Test notification",
      subtitle: "You'll get root causes and one-tap merge buttons here.",
      sections: [],
      footer: null,
      diff: null,
      buttons: [],
      incidentUrl: appUrl,
      prUrl: null,
      color,
    };
  }
  const shortId = formatShortId(incident.seq);
  const incidentUrl = `${appUrl}/incidents/${incident.id}`;
  const prUrl = fix?.prUrl ?? null;

  const subtitle = [
    project.name,
    incident.environment,
    `${incident.occurrences} event${incident.occurrences === 1 ? "" : "s"}`,
    incident.severity !== "medium" ? incident.severity : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const sections: NotificationMessage["sections"] = [];
  const closed = kind === "merged" || kind === "verified" || kind === "resolved";
  if (kind === "verified" && fix?.mergedAt)
    sections.push({
      label: "Verified",
      text: `No new errors since PR #${fix.prNumber} was merged. The fix held.`,
    });
  if (kind === "recurred" && fix?.mergedAt)
    sections.push({
      label: "Came back",
      text: `This error happened again ${minutesBetween(fix.mergedAt, new Date())} after PR #${fix.prNumber} was merged. Hotfix is diagnosing it again with that in mind.`,
    });
  const buttons: NotificationButton[] = [];
  let footer: string | null = null;

  if (analysis?.status === "completed") {
    if (analysis.summary)
      sections.push({ label: "What happened", text: truncate(analysis.summary, 400) });
    if (analysis.rootCause)
      sections.push({ label: "Root cause", text: truncate(analysis.rootCause, 700) });
    const evidence = Array.isArray(analysis.evidence)
      ? (analysis.evidence as unknown as VerifiedEvidence[])
      : [];
    if (evidence.length && !closed) {
      const ok = evidence.filter((e) => e.verified).length;
      sections.push({
        label: "Evidence",
        text: `${ok}/${evidence.length} verified${ok === 0 ? " · treat this diagnosis as a guess" : ""}`,
      });
    }
  } else {
    sections.push({ label: "Error", text: truncate(incident.message, 500) });
    if (incident.culprit) sections.push({ label: "Where", text: incident.culprit });
    if (analysis?.status === "failed" && analysis.error)
      sections.push({ label: "Why no fix", text: truncate(analysis.error, 300) });
  }

  if (fix && fix.status !== "dismissed") {
    const s = diffStats(fix.diff ?? "");
    const conf =
      analysis?.confidence != null ? ` · ${Math.round(analysis.confidence * 100)}% confidence` : "";
    const stats = `+${s.additions} −${s.deletions} in ${s.files} file${s.files === 1 ? "" : "s"}${conf}`;
    if (closed) footer = `Merged PR #${fix.prNumber} · ${stats}`;
    else if (fix.prNumber) footer = `PR #${fix.prNumber} · ${stats}`;
    else footer = `Patch ready · ${stats}`;
    if (fix.explanation && !closed)
      sections.push({ label: "Fix", text: truncate(fix.explanation, 400) });
  } else if (analysis?.manualSteps.length && !closed) {
    sections.push({
      label: "Next steps",
      text: analysis.manualSteps
        .slice(0, 4)
        .map((s) => `• ${s}`)
        .join("\n"),
    });
  }

  if (fix && fix.status !== "dismissed" && fix.prNumber && !closed) {
    const ci = ciLine(fix);
    if (ci) sections.push({ label: "CI", text: ci });
  }

  if ((kind === "pr_opened" || kind === "ci_failed") && fix?.status === "pr_open") {
    // Merge only once the repo's own CI passed (or it has none). GitHub still enforces
    // required checks and branch protection on top of this.
    if (kind === "pr_opened" && ciAllowsMerge(fix.ciStatus))
      buttons.push({
        label: fix.ciStatus === "none" ? "✅ Merge (untested)" : "✅ Merge",
        callback: `m:${fix.id}`,
        url: actionUrl("merge", incident.workspaceId, incident.id, fix.id),
        style: "primary",
      });
    buttons.push({
      label: "🙈 Dismiss",
      callback: `d:${fix.id}`,
      url: actionUrl("dismiss", incident.workspaceId, incident.id, fix.id),
      style: "danger",
    });
  } else if (fix?.status === "ready" && !closed) {
    buttons.push({
      label: "🚀 Open PR",
      callback: `p:${incident.id}`,
      url: actionUrl("open_pr", incident.workspaceId, incident.id, fix.id),
      style: "primary",
    });
  } else if (
    kind === "new" ||
    kind === "regressed" ||
    kind === "recurred" ||
    kind === "diagnosed" ||
    kind === "failed"
  ) {
    buttons.push({
      label: "✔︎ Resolve",
      callback: `r:${incident.id}`,
      url: actionUrl("resolve", incident.workspaceId, incident.id),
    });
  }
  buttons.push(...notificationLinks(incidentUrl, fix));

  return {
    kind,
    emoji,
    heading: unknownCi ? "CI status unknown" : heading,
    title: `${shortId} · ${truncate(analysis?.title ?? incident.title, 100)}`,
    subtitle,
    sections,
    footer,
    diff: fix && fix.status !== "dismissed" && !closed ? compactDiff(fix.diff ?? "") : null,
    buttons,
    incidentUrl,
    prUrl,
    color,
  };
}

/** Changed lines with file names and a little context, capped for chat apps. */
export function compactDiff(diff: string, maxLines = 40): string | null {
  const out: string[] = [];
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) out.push(`# ${line.slice(4).replace(/^b\//, "")}`);
    else if (line.startsWith("--- ") || line.startsWith("Index:") || line.startsWith("diff "))
      continue;
    else if (line.startsWith("@@")) out.push("…");
    else if (line !== "") out.push(line);
  }
  if (out.length === 0) return null;
  if (out.length > maxLines)
    return `${out.slice(0, maxLines).join("\n")}\n… ${out.length - maxLines} more lines, see the PR`;
  return out.join("\n");
}

function minutesBetween(a: Date, b: Date): string {
  const m = Math.max(1, Math.round((b.getTime() - a.getTime()) / 60_000));
  return m < 120 ? `${m} min` : `${Math.round(m / 60)} h`;
}

/** Merge is offered when CI passed, or when the repo has no CI (null = fixes from before CI checks). */
export function ciAllowsMerge(
  ciStatus: string | null,
  ciSha?: string | null,
  prHeadSha?: string,
): boolean {
  return (
    (ciStatus === null || ciStatus === "passed" || ciStatus === "none") &&
    (!ciSha || ciSha === prHeadSha)
  );
}

function ciLine(fix: Pick<Fix, "ciStatus" | "ciSummary">): string | null {
  switch (fix.ciStatus) {
    case "passed":
      return `✅ ${fix.ciSummary ?? "CI passed"}`;
    case "none":
      return `⚪ Untested: ${fix.ciSummary ?? "no CI checks ran on this PR"}. Review the diff.`;
    case "failed":
      return `❌ ${truncate(fix.ciSummary ?? "CI failed", 600)}`;
    case "unknown":
      return `⚠️ CI status unknown: ${fix.ciSummary ?? "Review the checks on GitHub."}`;
    case "pending":
      return "⏳ Waiting for CI";
    default:
      return null;
  }
}

export function notificationLinks(
  incidentUrl: string,
  fix: Pick<Fix, "prNumber" | "prUrl"> | null,
): NotificationButton[] {
  const links = [];
  if (fix?.prUrl) links.push({ label: `🔗 PR #${fix.prNumber}`, url: fix.prUrl });
  links.push({ label: "📋 Details", url: incidentUrl });
  return links;
}
