import { prisma } from "@hotfix/db";
import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { unauthorized } from "../lib/errors";
import { getAuth } from "../modules/auth/better-auth";

/** Resolve the Better Auth session cookie into `req.auth`. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const auth = await getAuth();
  if (!auth) return next(unauthorized("Set up GitHub sign-in first"));
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return next(unauthorized());

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
  });
  if (!membership) return next(unauthorized("No workspace for this account"));

  req.auth = {
    userId: session.user.id,
    workspaceId: membership.workspaceId,
    sessionId: session.session.id,
  };
  next();
};
