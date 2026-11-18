import { prisma } from "@hotfix/db";
import type { LoginInput, SignupInput, UserDTO } from "@hotfix/shared";
import { env } from "../../config/env";
import { randomToken, sha256 } from "../../lib/crypto";
import { conflict, forbidden, unauthorized } from "../../lib/errors";
import { SESSION_TTL_DAYS } from "../../lib/http";

// Verified against when the email is unknown, so response timing doesn't reveal which emails exist.
const dummyHash = Bun.password.hash("hotfix-timing-equalizer", { algorithm: "argon2id" });

async function createSession(userId: string, userAgent?: string) {
  const token = randomToken();
  await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(token),
      userAgent: userAgent?.slice(0, 300),
      expiresAt: new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return token;
}

export async function signup(input: SignupInput, userAgent?: string) {
  const userCount = await prisma.user.count();
  // The very first account can always be created, so a fresh install is never locked out.
  if (!env.ALLOW_SIGNUP && userCount > 0) throw forbidden("Sign-ups are disabled on this instance");

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict("An account with this email already exists");

  const passwordHash = await Bun.password.hash(input.password, { algorithm: "argon2id" });
  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash,
      memberships: {
        create: {
          role: "owner",
          workspace: {
            create: { name: `${input.name.split(" ")[0]}'s workspace`, settings: { create: {} } },
          },
        },
      },
    },
  });
  const token = await createSession(user.id, userAgent);
  return { token, user: await getMe(user.id) };
}

export async function login(input: LoginInput, userAgent?: string) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // Always verify a hash to keep timing roughly constant for unknown emails.
  const ok = await Bun.password.verify(input.password, user?.passwordHash ?? (await dummyHash));
  if (!user || !ok) throw unauthorized("Wrong email or password");
  const token = await createSession(user.id, userAgent);
  return { token, user: await getMe(user.id) };
}

export async function logout(sessionId: string) {
  await prisma.session.deleteMany({ where: { id: sessionId } });
}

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
    workspaceId: membership.workspaceId,
    workspaceName: membership.workspace.name,
  };
}

export async function signupAllowed(): Promise<boolean> {
  if (env.ALLOW_SIGNUP) return true;
  return (await prisma.user.count()) === 0;
}
