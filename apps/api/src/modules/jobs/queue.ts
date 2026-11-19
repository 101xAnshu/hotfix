import { type Job, prisma } from "@hotfix/db";
import type { JobType } from "@hotfix/shared";

export interface JobPayloads {
  analyze_incident: { incidentId: string };
  open_pull_request: { fixId: string };
  merge_pull_request: { fixId: string; actor?: string };
  notify: { incidentId: string; kind: NotifyKind };
  verify_fix: { fixId: string };
  watch_ci: { fixId: string };
}
export type NotifyKind =
  | "new"
  | "diagnosed"
  | "pr_opened"
  | "merged"
  | "failed"
  | "regressed"
  /** The merged fix held: no recurrence in the watch window. */
  | "verified"
  /** CI failed on the PR, and the one repair attempt didn't fix it. */
  | "ci_failed"
  /** The error came back after the fix was merged. */
  | "recurred"
  /** Resolved by hand (closes PagerDuty incidents; chat apps skip it). */
  | "resolved"
  | "test";

export async function enqueue<T extends JobType>(
  type: T,
  payload: JobPayloads[T],
  opts: { delayMs?: number; maxAttempts?: number } = {},
): Promise<Job> {
  return prisma.job.create({
    data: {
      type,
      payload: payload as object,
      maxAttempts: opts.maxAttempts ?? 3,
      runAt: new Date(Date.now() + (opts.delayMs ?? 0)),
    },
  });
}

/** Atomically claim the next due job (FOR UPDATE SKIP LOCKED → safe across workers). */
export async function claimNextJob(workerId: string): Promise<Job | null> {
  const rows = await prisma.$queryRaw<Job[]>`
    UPDATE "Job"
       SET status = 'running'::"JobStatus",
           "lockedAt" = now(),
           "lockedBy" = ${workerId},
           attempts = attempts + 1,
           "updatedAt" = now()
     WHERE id = (
       SELECT id FROM "Job"
        WHERE status = 'queued'::"JobStatus" AND "runAt" <= now()
        ORDER BY "runAt" ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
     )
 RETURNING *`;
  return rows[0] ?? null;
}

export async function completeJob(id: string) {
  await prisma.job.update({
    where: { id },
    data: { status: "done", lockedAt: null, lockedBy: null },
  });
}

/** Retry with exponential backoff, or mark failed. Returns true when the job will not run again. */
export async function failJob(job: Job, error: unknown): Promise<boolean> {
  const message = error instanceof Error ? error.message : String(error);
  const final = job.attempts >= job.maxAttempts;
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: final ? "failed" : "queued",
      lastError: message.slice(0, 2000),
      lockedAt: null,
      lockedBy: null,
      runAt: final ? undefined : new Date(Date.now() + 2 ** job.attempts * 10_000),
    },
  });
  return final;
}

/** Requeue jobs whose worker died mid-run. */
export async function recoverStaleJobs(staleAfterMs = 10 * 60_000) {
  const { count } = await prisma.job.updateMany({
    where: { status: "running", lockedAt: { lt: new Date(Date.now() - staleAfterMs) } },
    data: { status: "queued", lockedAt: null, lockedBy: null },
  });
  return count;
}

/** Drop finished jobs older than a week to keep the table small. */
export async function pruneJobs() {
  await prisma.job.deleteMany({
    where: {
      status: { in: ["done", "failed"] },
      updatedAt: { lt: new Date(Date.now() - 7 * 24 * 60 * 60_000) },
    },
  });
}
