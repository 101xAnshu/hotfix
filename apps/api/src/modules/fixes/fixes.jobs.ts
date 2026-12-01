import { prisma } from "@hotfix/db";
import { logActivity } from "../activity/activity.service";
import { enqueue } from "../jobs/queue";
import { registerJobHandler } from "../jobs/registry";
import { failCiWatch, watchCi } from "./ci";
import { mergeFix, openPullRequest } from "./fixes.service";

registerJobHandler("open_pull_request", {
  run: ({ fixId }) => openPullRequest(fixId),
  async onFinalFailure({ fixId }, error) {
    const message = (error as Error)?.message ?? String(error);
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.fix.updateMany({
        where: { id: fixId, status: "ready", incident: { stage: "fixing" } },
        data: { status: "failed", error: message },
      });
      if (count !== 1) return;
      const { incidentId } = await tx.fix.findUniqueOrThrow({
        where: { id: fixId },
        select: { incidentId: true },
      });
      const incident = await tx.incident.updateMany({
        where: { id: incidentId, stage: "fixing" },
        data: { stage: "fix_ready" },
      });
      if (incident.count !== 1) return;
      await logActivity(incidentId, "pr.failed", `Could not open a pull request: ${message}`, {
        db: tx,
      });
      await enqueue("notify", { incidentId, kind: "diagnosed" }, { db: tx });
    });
  },
});

registerJobHandler("merge_pull_request", {
  run: ({ fixId, actor }) => mergeFix(fixId, actor ?? "Hotfix"),
});

registerJobHandler("watch_ci", {
  run: ({ fixId, headSha }) => watchCi(fixId, headSha),
  onFinalFailure: ({ fixId, headSha }, error) => failCiWatch(fixId, headSha, error),
});
