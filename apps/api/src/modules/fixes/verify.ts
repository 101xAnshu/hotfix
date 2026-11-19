import { prisma } from "@hotfix/db";
import { env } from "../../config/env";
import { logActivity } from "../activity/activity.service";
import { enqueue } from "../jobs/queue";
import { registerJobHandler } from "../jobs/registry";

const MIN = 60_000;

/** Errors this soon after a merge are expected (the deploy isn't out yet). */
export function withinGrace(mergedAt: Date, at: Date): boolean {
  return at.getTime() - mergedAt.getTime() < env.FIX_GRACE_MINUTES * MIN;
}

/** Called right after a merge: check back once the watch window has passed. */
export async function scheduleFixVerification(fixId: string) {
  await enqueue("verify_fix", { fixId }, { delayMs: env.FIX_VERIFY_MINUTES * MIN });
}

/** The most recent merged fix that hasn't been judged yet, if any. */
export async function pendingMergedFix(incidentId: string) {
  return prisma.fix.findFirst({
    where: { incidentId, status: "merged", outcome: null, mergedAt: { not: null } },
    orderBy: { mergedAt: "desc" },
  });
}

/** The error came back after the grace period: the fix didn't work. */
export async function markFixRecurred(fixId: string, incidentId: string, mergedAt: Date) {
  const minutes = Math.max(1, Math.round((Date.now() - mergedAt.getTime()) / MIN));
  await prisma.fix.update({
    where: { id: fixId },
    data: { outcome: "recurred", outcomeAt: new Date() },
  });
  const fix = await prisma.fix.findUnique({ where: { id: fixId } });
  await logActivity(
    incidentId,
    "fix.recurred",
    `The error came back ${minutes} min after PR #${fix?.prNumber} was merged. The fix didn't hold.`,
  );
  await enqueue("notify", { incidentId, kind: "recurred" });
}

registerJobHandler("verify_fix", {
  async run({ fixId }) {
    const fix = await prisma.fix.findUnique({ where: { id: fixId } });
    if (!fix?.mergedAt || fix.outcome || fix.status !== "merged") return;
    const since = new Date(fix.mergedAt.getTime() + env.FIX_GRACE_MINUTES * MIN);
    const after = await prisma.event.count({
      where: { incidentId: fix.incidentId, occurredAt: { gte: since } },
    });
    if (after > 0) return; // Recurrence is handled at ingest time.
    await prisma.fix.update({
      where: { id: fix.id },
      data: { outcome: "verified", outcomeAt: new Date() },
    });
    await logActivity(
      fix.incidentId,
      "fix.verified",
      `No new errors in the ${env.FIX_VERIFY_MINUTES} min after PR #${fix.prNumber} was merged`,
    );
    await enqueue("notify", { incidentId: fix.incidentId, kind: "verified" });
  },
});
