import { prisma } from "@hotfix/db";
import { HttpError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { logActivity } from "../activity/activity.service";
import { githubForProject } from "../github/github.app";
import { removeFixActions } from "../notifications/notifications.service";
import { mergeFix } from "./fixes.service";

/** How often the worker looks for PRs merged or closed on GitHub. */
export const PR_SYNC_EVERY_MS = 2 * 60_000;
/** Open PRs checked per pass, oldest first. */
const BATCH = 25;

/**
 * Hotfix's GitHub App subscribes to no events (GitHub rejects webhook URLs that aren't public),
 * so a PR merged or closed on GitHub is found by polling. A merged PR is recorded exactly like a
 * merge from Hotfix (recovery checks start), and a closed one stops offering Merge.
 */
export async function syncOpenPullRequests(): Promise<void> {
  const fixes = await prisma.fix.findMany({
    where: { status: "pr_open", prNumber: { not: null }, actionClaim: null },
    orderBy: { updatedAt: "asc" },
    take: BATCH,
    select: { id: true },
  });
  for (const { id } of fixes) {
    await syncPullRequest(id).catch((err) =>
      logger.warn("pull request sync failed", { fixId: id, err }),
    );
  }
}

export async function syncPullRequest(fixId: string): Promise<void> {
  const fix = await prisma.fix.findUnique({
    where: { id: fixId },
    include: { incident: { include: { project: true } } },
  });
  if (fix?.status !== "pr_open" || !fix.prNumber) return;
  const { project } = fix.incident;
  const gh = await githubForProject(project);
  const pr = await gh.getPullRequest(project.repoOwner, project.repoName, fix.prNumber);
  if (pr.merged) {
    try {
      // Sync only: the PR is merged, so mergeFix records it without calling GitHub's merge.
      await mergeFix(fix.id, "GitHub", true);
    } catch (err) {
      // Someone else is acting on this fix right now; the next pass picks it up.
      if (!(err instanceof HttpError)) throw err;
    }
    return;
  }
  if (pr.state === "closed") {
    const { count } = await prisma.$transaction(async (tx) => {
      const res = await tx.fix.updateMany({
        where: { id: fix.id, status: "pr_open", actionClaim: null },
        data: { status: "closed" },
      });
      if (res.count)
        await tx.incident.update({ where: { id: fix.incidentId }, data: { stage: "diagnosed" } });
      return res;
    });
    if (!count) return;
    await removeFixActions(fix.incidentId, [fix.id]);
    await logActivity(
      fix.incidentId,
      "pr.closed",
      `PR #${fix.prNumber} was closed on GitHub without merging`,
      { actor: "GitHub" },
    );
    return;
  }
  // Still open: bump updatedAt so the next pass starts with other PRs.
  await prisma.fix.updateMany({
    where: { id: fix.id, status: "pr_open" },
    data: { updatedAt: new Date() },
  });
}
