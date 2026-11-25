import { beforeEach, describe, expect, test } from "bun:test";
import { prisma } from "@hotfix/db";
import {
  claimNextJob,
  completeJob,
  failJob,
  recoverStaleJobs,
  renewJobLease,
} from "../../src/modules/jobs/queue";
import { job, resetDb } from "./harness";

describe.skipIf(!process.env.TEST_DATABASE_URL)("job lease recovery", () => {
  beforeEach(resetDb);
  for (const result of ["done", "failed"] as const) {
    test(`only the current worker may renew and finish a recovered job (${result})`, async () => {
      const { id } = await job();
      await prisma.job.update({ where: { id }, data: { maxAttempts: 2 } });
      const first = (await claimNextJob("worker-a"))!;
      expect(first.id).toBe(id);
      await prisma.job.update({ where: { id }, data: { lockedAt: new Date(0) } });
      expect(await recoverStaleJobs()).toBe(1);
      const second = (await claimNextJob("worker-b"))!;
      expect(second).toMatchObject({ id, lockedBy: "worker-b", attempts: 2 });
      const read = () => prisma.job.findUniqueOrThrow({ where: { id } });
      const before = await read();
      expect(await completeJob(first)).toBe(false);
      expect(await failJob(first, "stale")).toBe(false);
      expect(await renewJobLease(first)).toBe(false);
      expect(await read()).toEqual(before);
      expect(await renewJobLease(second)).toBe(true);
      expect(result === "done" ? await completeJob(second) : await failJob(second, "current")).toBe(
        true,
      );
      expect(await read()).toMatchObject({
        status: result,
        lockedBy: null,
        lockedAt: null,
        lastError: result === "done" ? null : "current",
      });
    });
  }
});
