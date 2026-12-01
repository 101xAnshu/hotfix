import { prisma } from "@hotfix/db";
import { logActivity } from "../activity/activity.service";
import { enqueue } from "../jobs/queue";
import { registerJobHandler } from "../jobs/registry";
import { runAnalysis } from "./analysis.service";

registerJobHandler("analyze_incident", {
  run: ({ incidentId }) => runAnalysis(incidentId),
  async onFinalFailure({ incidentId }, error) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.incident.updateMany({
        where: { id: incidentId, stage: { in: ["queued", "analyzing"] } },
        data: { stage: "failed" },
      });
      if (count !== 1) return;
      await logActivity(
        incidentId,
        "analysis.failed",
        `Gave up after retries: ${(error as Error)?.message ?? error}`,
        { db: tx },
      );
      await enqueue("notify", { incidentId, kind: "failed" }, { db: tx });
    });
  },
});
