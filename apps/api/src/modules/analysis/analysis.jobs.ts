import { prisma } from "@hotfix/db";
import { logActivity } from "../activity/activity.service";
import { enqueue } from "../jobs/queue";
import { registerJobHandler } from "../jobs/registry";
import { runAnalysis } from "./analysis.service";

registerJobHandler("analyze_incident", {
  run: ({ incidentId }) => runAnalysis(incidentId),
  async onFinalFailure({ incidentId }, error) {
    await prisma.incident
      .update({ where: { id: incidentId }, data: { stage: "failed" } })
      .catch(() => {});
    await logActivity(
      incidentId,
      "analysis.failed",
      `Gave up after retries: ${(error as Error)?.message ?? error}`,
    );
    await enqueue("notify", { incidentId, kind: "failed" });
  },
});
