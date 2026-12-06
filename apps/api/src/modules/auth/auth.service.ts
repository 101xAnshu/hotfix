import { prisma } from "@hotfix/db";
import type { AuthConfigDTO, UserDTO } from "@hotfix/shared";
import { env } from "../../config/env";
import { decryptJson } from "../../lib/crypto";
import { unauthorized } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { getGithubApp } from "../github/github.app";
import { botHash } from "../notifications/telegram-chats";

export async function getMe(userId: string): Promise<UserDTO> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      memberships: { include: { workspace: true }, orderBy: { createdAt: "asc" }, take: 1 },
    },
  });
  const membership = user.memberships[0];
  if (!membership) throw unauthorized("No workspace for this account");
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    workspaceId: membership.workspaceId,
    workspaceName: membership.workspace.name,
  };
}

export async function authConfig(): Promise<AuthConfigDTO> {
  const [app, users] = await Promise.all([getGithubApp(), prisma.user.count()]);
  return {
    githubReady: !!app,
    signupAllowed: env.ALLOW_SIGNUP || users === 0,
    hosted: env.HOSTED,
  };
}

/** Jobs that point at anything in the workspace, so the worker doesn't chase deleted rows. */
async function deleteWorkspaceJobs(workspaceId: string) {
  await prisma.$executeRaw`
    DELETE FROM "Job" WHERE status <> 'running' AND (
      payload->>'projectId' IN (SELECT id FROM "Project" WHERE "workspaceId" = ${workspaceId})
      OR payload->>'incidentId' IN (SELECT id FROM "Incident" WHERE "workspaceId" = ${workspaceId})
      OR payload->>'channelId' IN
        (SELECT id FROM "NotificationChannel" WHERE "workspaceId" = ${workspaceId})
      OR payload->>'fixId' IN (
        SELECT f.id FROM "Fix" f JOIN "Incident" i ON i.id = f."incidentId"
        WHERE i."workspaceId" = ${workspaceId}
      )
    )`;
}

/**
 * Deletes the user. Workspaces they were the only member of go with them, with everything in
 * them; shared workspaces stay, and if the user owned one the longest-standing member takes over.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const memberships = await prisma.membership.findMany({ where: { userId } });
  const botTokens = new Set<string>();
  for (const m of memberships) {
    const others = await prisma.membership.findMany({
      where: { workspaceId: m.workspaceId, userId: { not: userId } },
      orderBy: { createdAt: "asc" },
    });
    if (others.length > 0) {
      if (m.role === "owner" && !others.some((o) => o.role === "owner"))
        await prisma.membership.update({ where: { id: others[0]!.id }, data: { role: "owner" } });
      continue;
    }
    const channels = await prisma.notificationChannel.findMany({
      where: { workspaceId: m.workspaceId, type: "telegram" },
    });
    for (const c of channels) {
      const token = decryptJson<{ botToken?: string }>(c.configEnc).botToken;
      if (token) botTokens.add(token);
    }
    await deleteWorkspaceJobs(m.workspaceId);
    await prisma.workspace.delete({ where: { id: m.workspaceId } });
  }
  await prisma.user.delete({ where: { id: userId } });

  // Chats remembered for "Find my chat", for bots no remaining channel uses.
  if (botTokens.size) {
    const remaining = await prisma.notificationChannel.findMany({ where: { type: "telegram" } });
    const inUse = new Set(
      remaining.map((c) => decryptJson<{ botToken?: string }>(c.configEnc).botToken),
    );
    const hashes = [...botTokens].filter((t) => !inUse.has(t)).map(botHash);
    if (hashes.length) await prisma.telegramChat.deleteMany({ where: { botHash: { in: hashes } } });
  }
  logger.info("account deleted", { userId, workspaces: memberships.length });
}
