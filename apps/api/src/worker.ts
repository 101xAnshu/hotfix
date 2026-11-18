/** Standalone worker process: `bun src/worker.ts` (use with RUN_WORKER_IN_PROCESS=false on the API). */
import { prisma } from "@hotfix/db";
import { logger } from "./lib/logger";
import { startWorker } from "./modules/jobs/worker";

const stop = startWorker();

async function shutdown(signal: string) {
  logger.info(`worker received ${signal}, draining`);
  await stop();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
