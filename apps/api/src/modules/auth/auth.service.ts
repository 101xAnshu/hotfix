import { prisma } from "@hotfix/db";
import type { AuthConfigDTO, UserDTO } from "@hotfix/shared";
import { env } from "../../config/env";
import { capture } from "../../lib/analytics";
import { unauthorized } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { cancelForDeletedWorkspace } from "../billing/billing.service";
import { getGithubApp } from "../github/github.app";
import {
  deleteWorkspaceJobs,
  forgetUnusedTelegramBots,
  telegramTokens,
} from "../workspaces/workspace-data";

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

/**
 * Deletes the user. Workspaces they were the only member of go with them, with everything in
 * them, and their subscription is cancelled; shared workspaces stay, and if the user owned one
 * the longest-standing member takes over.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    include: { workspace: true },
  });
  const solo: typeof memberships = [];
  const shared: { m: (typeof memberships)[number]; others: { id: string; role: string }[] }[] = [];
  for (const m of memberships) {
    const others = await prisma.membership.findMany({
      where: { workspaceId: m.workspaceId, userId: { not: userId } },
      orderBy: { createdAt: "asc" },
    });
    if (others.length > 0) shared.push({ m, others });
    else solo.push(m);
  }
  // Cancel every subscription before deleting anything: if one can't be cancelled, the account
  // stays as it was and the person can try again.
  for (const m of solo) await cancelForDeletedWorkspace(m.workspace);
  for (const { m, others } of shared) {
    if (m.role === "owner" && !others.some((o) => o.role === "owner"))
      await prisma.membership.update({ where: { id: others[0]!.id }, data: { role: "owner" } });
  }
  const botTokens: string[] = [];
  for (const m of solo) {
    botTokens.push(...(await telegramTokens(m.workspaceId)));
    await deleteWorkspaceJobs(m.workspaceId);
    await prisma.workspace.delete({ where: { id: m.workspaceId } });
  }
  await prisma.user.delete({ where: { id: userId } });
  await forgetUnusedTelegramBots(botTokens);
  logger.info("account deleted", { userId, workspaces: memberships.length });
  capture(userId, "account_deleted", { paid: solo.some((m) => !!m.workspace.subscribedAt) });
}
