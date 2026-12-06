import { prisma } from "@hotfix/db";
import type { AuthConfigDTO, UserDTO } from "@hotfix/shared";
import { env } from "../../config/env";
import { unauthorized } from "../../lib/errors";
import { getGithubApp } from "../github/github.app";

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
