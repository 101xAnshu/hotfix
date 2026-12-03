import { type Deploy, Prisma, prisma } from "@hotfix/db";
import { logger } from "../../lib/logger";
import { checkNewRelease } from "../fixes/verify";
import { setDeployLookup } from "../metrics/detector";

/**
 * Deploys, inferred from the `release` on incoming events and requests: the first time a new
 * release shows up, that's when it went live. A problem that starts within 30 minutes after a
 * deploy is linked to it, and the deploy's commits become the main suspects.
 */

export const DEPLOY_LINK_MS = 30 * 60_000;

const SHA = /^[0-9a-f]{7,40}$/i;

export function shaOf(release: string): string | null {
  return SHA.test(release) ? release.toLowerCase() : null;
}

/** Short label for titles: "abc1234" for a SHA, else the release itself (trimmed). */
export function deployLabel(d: Pick<Deploy, "release" | "sha">): string {
  return d.sha ? d.sha.slice(0, 7) : d.release.slice(0, 16);
}

export async function recordReleases(
  projectId: string,
  items: { release?: string | null; at?: Date; occurredAt?: Date }[],
): Promise<void> {
  const first = new Map<string, Date>();
  for (const i of items) {
    const release = i.release?.trim().slice(0, 120);
    const at = i.at ?? i.occurredAt;
    if (!release || !at) continue;
    const seen = first.get(release);
    if (!seen || at < seen) first.set(release, at);
  }
  for (const [release, at] of first) {
    try {
      const existing = await prisma.deploy.findUnique({
        where: { projectId_release: { projectId, release } },
      });
      if (existing) {
        if (at < existing.at)
          await prisma.deploy.update({ where: { id: existing.id }, data: { at } });
        continue;
      }
      const previous = await prisma.deploy.findFirst({
        where: { projectId, at: { lte: at } },
        orderBy: { at: "desc" },
      });
      await prisma.deploy.create({
        data: {
          projectId,
          release,
          sha: shaOf(release),
          previousRelease: previous?.release ?? null,
          previousSha: previous?.sha ?? null,
          at,
        },
      });
      // A merged fix may be waiting for the release that carries it.
      if (shaOf(release)) await checkNewRelease(projectId, release);
    } catch (err) {
      // Two batches raced to create the same release: fine.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue;
      logger.warn("could not record deploy", { projectId, release, err });
    }
  }
}

/** The deploy that went live in the 30 minutes before `at` (not the first release ever seen). */
export async function findRecentDeploy(projectId: string, at: Date): Promise<Deploy | null> {
  return prisma.deploy.findFirst({
    where: {
      projectId,
      previousRelease: { not: null },
      at: { lte: at, gte: new Date(at.getTime() - DEPLOY_LINK_MS) },
    },
    orderBy: { at: "desc" },
  });
}

setDeployLookup(async (projectId, at) => {
  const d = await findRecentDeploy(projectId, at);
  return d ? { label: deployLabel(d), release: d.release } : null;
});
