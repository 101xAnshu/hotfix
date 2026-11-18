import { prisma } from "@hotfix/db";
import type { RequestHandler } from "express";
import { sha256 } from "../lib/crypto";
import { unauthorized } from "../lib/errors";
import { parseCookies, SESSION_COOKIE } from "../lib/http";

const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

/** Resolve the session cookie (or `Authorization: Bearer`) into `req.auth`. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const bearer = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const token = bearer ?? parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) return next(unauthorized());

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { memberships: { orderBy: { createdAt: "asc" }, take: 1 } } } },
  });
  if (!session || session.expiresAt < new Date())
    return next(unauthorized("Your session expired, sign in again"));
  const membership = session.user.memberships[0];
  if (!membership) return next(unauthorized("No workspace for this account"));

  if (Date.now() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    await prisma.session.update({ where: { id: session.id }, data: { lastUsedAt: new Date() } });
  }

  req.auth = { userId: session.userId, workspaceId: membership.workspaceId, sessionId: session.id };
  next();
};
