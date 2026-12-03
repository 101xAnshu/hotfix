import { type Fix, type Prisma, prisma } from "@hotfix/db";
import { env } from "../../config/env";
import { logger } from "../../lib/logger";
import { logActivity } from "../activity/activity.service";
import { githubForProject } from "../github/github.app";
import { enqueue } from "../jobs/queue";
import { registerJobHandler } from "../jobs/registry";

/**
 * A merge isn't recovery. After a merge the incident stays open ("Fix merged, recovery
 * unconfirmed") until Hotfix sees events from a release that contains the merge commit. The
 * recurrence window starts then: no error for FIX_VERIFY_MINUTES confirms recovery, an error
 * from that release (or a later one) means the fix didn't hold. With no newer release, the
 * incident stays unconfirmed until a person closes it.
 */

const MIN = 60_000;

/** Errors this soon after a merge are expected (the deploy isn't out yet). Legacy fixes only. */
export function withinGrace(mergedAt: Date, at: Date): boolean {
  return at.getTime() - mergedAt.getTime() < env.FIX_GRACE_MINUTES * MIN;
}

/** The most recent merged fix that hasn't been judged yet, if any. */
export async function pendingMergedFix(incidentId: string) {
  return prisma.fix.findFirst({
    where: { incidentId, status: "merged", outcome: null, mergedAt: { not: null } },
    orderBy: { mergedAt: "desc" },
  });
}

/**
 * Does this event show the error after the fix went live? Events from a release first seen
 * before the fix's release are old code still running (rollout overlap) and don't count. Events
 * without a release count once the deploy grace period has passed.
 */
export function countsAsRecurrence(
  fix: Pick<Fix, "deployedAt">,
  event: { occurredAt: Date; release: string | null },
  releaseSeenAt: Date | null | undefined,
): boolean {
  if (!fix.deployedAt || event.occurredAt < fix.deployedAt) return false;
  if (!event.release)
    return event.occurredAt.getTime() - fix.deployedAt.getTime() >= env.FIX_GRACE_MINUTES * MIN;
  // A release with no deploy row yet is newer than every release seen so far.
  return !releaseSeenAt || releaseSeenAt >= fix.deployedAt;
}

export async function releaseSeenAt(projectId: string, release: string | null) {
  if (!release) return null;
  const deploy = await prisma.deploy.findUnique({
    where: { projectId_release: { projectId, release: release.trim().slice(0, 120) } },
    select: { at: true },
  });
  return deploy?.at ?? null;
}

/** The error came back after the fix went live: the fix didn't work. */
export async function markFixRecurred(
  fixId: string,
  incidentId: string,
  since: Date,
  db: Prisma.TransactionClient,
) {
  const minutes = Math.max(1, Math.round((Date.now() - since.getTime()) / MIN));
  const { count } = await db.fix.updateMany({
    where: { id: fixId, outcome: null },
    data: { outcome: "recurred", outcomeAt: new Date() },
  });
  if (!count) return false;
  const fix = await db.fix.findUnique({ where: { id: fixId } });
  await logActivity(
    incidentId,
    "fix.recurred",
    fix?.deployedRelease
      ? `The error came back ${minutes} min after release ${fix.deployedRelease.slice(0, 12)} with PR #${fix.prNumber} went live. The fix didn't hold.`
      : `The error came back ${minutes} min after PR #${fix?.prNumber} was merged. The fix didn't hold.`,
    { db },
  );
  await enqueue("notify", { incidentId, kind: "recurred" }, { db });
  return true;
}

/** After a merge: check the releases already seen since then (the merge may have been on GitHub). */
export async function scheduleDeployChecks(
  fixId: string,
  projectId: string,
  since: Date,
  db: Prisma.TransactionClient,
) {
  const deploys = await db.deploy.findMany({
    where: { projectId, sha: { not: null }, at: { gte: since } },
    orderBy: { at: "asc" },
    take: 10,
  });
  for (const d of deploys) await enqueue("check_fix_deploy", { fixId, release: d.release }, { db });
}

/** A release was seen for the first time: does it carry a merged fix that's waiting? */
export async function checkNewRelease(projectId: string, release: string) {
  const fixes = await prisma.fix.findMany({
    where: {
      status: "merged",
      outcome: null,
      deployedAt: null,
      mergeSha: { not: null },
      incident: { projectId },
    },
    select: { id: true },
  });
  for (const f of fixes) await enqueue("check_fix_deploy", { fixId: f.id, release });
}

registerJobHandler("check_fix_deploy", {
  async run({ fixId, release }) {
    const fix = await prisma.fix.findUnique({
      where: { id: fixId },
      include: { incident: { include: { project: true } } },
    });
    if (!fix?.mergeSha || fix.status !== "merged" || fix.outcome || fix.deployedAt) return;
    const { project } = fix.incident;
    const deploy = await prisma.deploy.findUnique({
      where: { projectId_release: { projectId: project.id, release } },
    });
    // Only releases that are commits can be checked against the merge.
    if (!deploy?.sha) return;
    const gh = await githubForProject(project);
    const contains = await gh.containsCommit(
      project.repoOwner,
      project.repoName,
      fix.mergeSha,
      deploy.sha,
    );
    if (!contains) return;

    const deployedAt = deploy.at;
    const recurred = await prisma.$transaction(async (tx) => {
      const { count } = await tx.fix.updateMany({
        where: { id: fix.id, deployedAt: null, outcome: null },
        data: { deployedAt, deployedRelease: release },
      });
      if (!count) return null;
      await logActivity(
        fix.incidentId,
        "fix.deployed",
        `Release ${release.slice(0, 12)} contains PR #${fix.prNumber}; watching for ${env.FIX_VERIFY_MINUTES} min`,
        { db: tx },
      );
      // Errors that arrived before this check ran.
      const events = await tx.event.findMany({
        where: { incidentId: fix.incidentId, occurredAt: { gte: deployedAt } },
        select: { occurredAt: true, release: true },
        orderBy: { occurredAt: "asc" },
        take: 50,
      });
      for (const e of events) {
        const seen = e.release
          ? (
              await tx.deploy.findUnique({
                where: { projectId_release: { projectId: project.id, release: e.release } },
                select: { at: true },
              })
            )?.at
          : null;
        if (countsAsRecurrence({ deployedAt }, e, seen)) {
          await markFixRecurred(fix.id, fix.incidentId, deployedAt, tx);
          await reopenForRecurrence(tx, fix.incidentId, project.autoAnalyze);
          return true;
        }
      }
      const due = deployedAt.getTime() + env.FIX_VERIFY_MINUTES * MIN;
      await enqueue("verify_fix", { fixId }, { db: tx, delayMs: Math.max(0, due - Date.now()) });
      return false;
    });
    logger.info("fix deploy checked", { fixId, release, recurred });
  },
});

/** The fix didn't hold: the incident is open again and goes back through the pipeline. */
export async function reopenForRecurrence(
  tx: Prisma.TransactionClient,
  incidentId: string,
  autoAnalyze: boolean,
) {
  await tx.incident.update({
    where: { id: incidentId },
    data: { status: "open", resolvedAt: null, stage: autoAnalyze ? "queued" : "idle" },
  });
  if (autoAnalyze) await enqueue("analyze_incident", { incidentId }, { db: tx });
}

registerJobHandler("verify_fix", {
  async run({ fixId }) {
    const fix = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Fix" WHERE id = ${fixId} FOR UPDATE`;
      const fix = await tx.fix.findUnique({ where: { id: fixId } });
      // No release with the fix seen yet: stays unconfirmed until one is, or a person closes it.
      if (!fix?.deployedAt || fix.outcome || fix.status !== "merged") return;
      const due = fix.deployedAt.getTime() + env.FIX_VERIFY_MINUTES * MIN;
      if (Date.now() < due - 1000) return;
      const { count } = await tx.fix.updateMany({
        where: { id: fix.id, outcome: null },
        data: { outcome: "verified", outcomeAt: new Date() },
      });
      if (count !== 1) return null;
      const incident = await tx.incident.findUniqueOrThrow({ where: { id: fix.incidentId } });
      await tx.incident.update({
        where: { id: fix.incidentId },
        data: {
          stage: "recovered",
          ...(incident.status === "open" ? { status: "resolved", resolvedAt: new Date() } : {}),
        },
      });
      return fix;
    });
    if (!fix) return;
    await logActivity(
      fix.incidentId,
      "fix.verified",
      `Recovery confirmed: no new errors in the ${env.FIX_VERIFY_MINUTES} min after release ${fix.deployedRelease?.slice(0, 12)} went live`,
    );
    await enqueue("notify", { incidentId: fix.incidentId, kind: "verified", fixId: fix.id });
  },
});
