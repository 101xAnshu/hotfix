import { loginSchema, signupSchema } from "@hotfix/shared";
import { Router } from "express";
import { clearSessionCookie, parseBody, setSessionCookie } from "../../lib/http";
import { requireAuth } from "../../middleware/auth";
import { rateLimit } from "../../middleware/rate-limit";
import * as auth from "./auth.service";

export const authRouter = Router();
const limiter = rateLimit({ limit: 10, windowMs: 60_000 });

authRouter.get("/config", async (_req, res) => {
  res.json({ signupAllowed: await auth.signupAllowed() });
});

authRouter.post("/signup", limiter, async (req, res) => {
  const { token, user } = await auth.signup(
    parseBody(signupSchema, req),
    req.headers["user-agent"],
  );
  setSessionCookie(res, token);
  res.status(201).json({ user, token });
});

authRouter.post("/login", limiter, async (req, res) => {
  const { token, user } = await auth.login(parseBody(loginSchema, req), req.headers["user-agent"]);
  setSessionCookie(res, token);
  res.json({ user, token });
});

authRouter.post("/logout", requireAuth, async (req, res) => {
  await auth.logout(req.auth!.sessionId);
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json({ user: await auth.getMe(req.auth!.userId) });
});
