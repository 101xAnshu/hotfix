import { prisma } from "@hotfix/db";
import { logActivity } from "../activity/activity.service";
import { enqueue } from "../jobs/queue";
import { registerJobHandler } from "../jobs/registry";
import { watchCi } from "./ci";
import { mergeFix, openPullRequest } from "./fixes.service";

registerJobHandler("open_pull_request", {
  run: ({ fixId }) => openPullRequest(fixId),
  async onFinalFailure({ fixId }, error) {
    const message = (error as Error)?.message ?? String(error);
    const fix = await prisma.fix.update({
      where: { id: fixId },
      data: { status: "failed", error: message },
    });
    await prisma.incident.update({ where: { id: fix.incidentId }, data: { stage: "fix_ready" } });
    await logActivity(fix.incidentId, "pr.failed", `Could not open a pull request: ${message}`);
    await enqueue("notify", { incidentId: fix.incidentId, kind: "diagnosed" });
  },
});

registerJobHandler("merge_pull_request", {
  run: ({ fixId, actor }) => mergeFix(fixId, actor ?? "Hotfix"),
});

registerJobHandler("watch_ci", {
  run: ({ fixId }) => watchCi(fixId),
  async onFinalFailure({ fixId }, error) {
    const fix = await prisma.fix.update({
      where: { id: fixId },
      data: {
        ciStatus: "failed",
        ciSummary: `Hotfix couldn't read the CI results: ${(error as Error)?.message ?? error}`,
      },
    });
    await prisma.incident.update({ where: { id: fix.incidentId }, data: { stage: "needs_human" } });
    await logActivity(fix.incidentId, "ci.failed", "Couldn't read CI results: needs a human");
    await enqueue("notify", { incidentId: fix.incidentId, kind: "ci_failed" });
  },
});
