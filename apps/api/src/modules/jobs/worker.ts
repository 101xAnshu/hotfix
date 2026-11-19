import { hostname } from "node:os";
import { env } from "../../config/env";
import { logger } from "../../lib/logger";
import { claimNextJob, completeJob, failJob, pruneJobs, recoverStaleJobs } from "./queue";
import { getJobHandler } from "./registry";
// Side-effect imports: each module registers its job handlers.
import "../analysis/analysis.jobs";
import "../fixes/fixes.jobs";
import "../fixes/verify";
import "../notifications/notifications.jobs";
import "../deploys/deploys.service"; // links spikes to deploys
import { DETECT_EVERY_MS, runDetector } from "../metrics/detector";
import { startTelegramPoller } from "../notifications/telegram.poller";

const IDLE_DELAY_MS = 1000;

export function startWorker(): () => Promise<void> {
  const workerId = `${hostname()}:${process.pid}:${Math.random().toString(36).slice(2, 6)}`;
  let running = true;
  let lastClaimErrorAt = 0;
  const inFlight = new Set<Promise<void>>();

  async function loop(slot: number) {
    while (running) {
      let job: Awaited<ReturnType<typeof claimNextJob>> = null;
      try {
        job = await claimNextJob(`${workerId}#${slot}`);
      } catch (err) {
        // DB unreachable: log once every 30s instead of every tick.
        if (Date.now() - lastClaimErrorAt > 30_000) {
          lastClaimErrorAt = Date.now();
          logger.error("failed to claim job (is the database reachable?)", {
            message: (err as Error).message.split("\n").filter(Boolean).pop(),
          });
        }
        await Bun.sleep(IDLE_DELAY_MS * 3);
      }
      if (!job) {
        await Bun.sleep(IDLE_DELAY_MS);
        continue;
      }
      const handler = getJobHandler(job.type);
      const started = Date.now();
      try {
        if (!handler) throw new Error(`No handler registered for job type "${job.type}"`);
        await handler.run(job.payload as never);
        await completeJob(job.id);
        logger.info("job done", { type: job.type, id: job.id, ms: Date.now() - started });
      } catch (err) {
        const final = await failJob(job, err);
        logger.warn("job failed", {
          type: job.type,
          id: job.id,
          attempt: job.attempts,
          final,
          err,
        });
        if (final)
          await handler
            ?.onFinalFailure?.(job.payload as never, err)
            .catch((e) => logger.error("onFinalFailure", { e }));
      }
    }
  }

  for (let i = 0; i < env.WORKER_CONCURRENCY; i++) {
    const p = loop(i).finally(() => inFlight.delete(p));
    inFlight.add(p);
  }

  const maintenance = setInterval(() => {
    recoverStaleJobs()
      .then((n) => n && logger.warn(`requeued ${n} stale job(s)`))
      .catch(() => {});
    pruneJobs().catch(() => {});
  }, 60_000);

  // Error-rate spikes and slowdowns (projects are claimed atomically, so this is safe to run
  // on every worker).
  const detector = setInterval(() => {
    runDetector().catch((err) => logger.warn("detector tick failed", { err }));
  }, DETECT_EVERY_MS);

  const stopPoller = startTelegramPoller();
  logger.info(`worker started (${env.WORKER_CONCURRENCY} slots)`, { workerId });

  return async () => {
    running = false;
    clearInterval(maintenance);
    clearInterval(detector);
    stopPoller();
    await Promise.race([Promise.all(inFlight), Bun.sleep(10_000)]);
  };
}
