import { type Prisma, prisma } from "@hotfix/db";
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
export async function scheduleFixVerification(fixId: string, db?: Prisma.TransactionClient) {
  await enqueue("verify_fix", { fixId }, { db, delayMs: env.FIX_VERIFY_MINUTES * MIN });
}

/** The most recent merged fix that hasn't been judged yet, if any. */
export async function pendingMergedFix(incidentId: string) {
  return prisma.fix.findFirst({
    where: { incidentId, status: "merged", outcome: null, mergedAt: { not: null } },
    orderBy: { mergedAt: "desc" },
  });
}

/** The error came back after the grace period: the fix didn't work. */
export async function markFixRecurred(
  fixId: string,
  incidentId: string,
  mergedAt: Date,
  db: Prisma.TransactionClient,
) {
  const minutes = Math.max(1, Math.round((Date.now() - mergedAt.getTime()) / MIN));
  const { count } = await db.fix.updateMany({
    where: { id: fixId, outcome: null },
    data: { outcome: "recurred", outcomeAt: new Date() },
  });
  if (!count) return false;
  const fix = await db.fix.findUnique({ where: { id: fixId } });
  await logActivity(
    incidentId,
    "fix.recurred",
    `The error came back ${minutes} min after PR #${fix?.prNumber} was merged. The fix didn't hold.`,
    { db },
  );
  await enqueue("notify", { incidentId, kind: "recurred" }, { db });
  return true;
}

registerJobHandler("verify_fix", {
  async run({ fixId }) {
    const fix = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Fix" WHERE id = ${fixId} FOR UPDATE`;
      const fix = await tx.fix.findUnique({ where: { id: fixId } });
      if (!fix?.mergedAt || fix.outcome || fix.status !== "merged") return;
      const since = new Date(fix.mergedAt.getTime() + env.FIX_GRACE_MINUTES * MIN);
      const after = await tx.event.count({
        where: { incidentId: fix.incidentId, occurredAt: { gte: since } },
      });
      if (after > 0) return; // Recurrence is handled at ingest time.
      const { count } = await tx.fix.updateMany({
        where: { id: fix.id, outcome: null },
        data: { outcome: "verified", outcomeAt: new Date() },
      });
      return count === 1 ? fix : null;
    });
    if (!fix) return;
    await logActivity(
      fix.incidentId,
      "fix.verified",
      `No new errors in the ${env.FIX_VERIFY_MINUTES} min after PR #${fix.prNumber} was merged`,
    );
    await enqueue("notify", { incidentId: fix.incidentId, kind: "verified" });
  },
});
