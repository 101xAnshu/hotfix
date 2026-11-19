import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import * as auth from "./auth.service";

/** Sign-in, sign-out and sessions are Better Auth's (/api/auth/*); these are app-level extras. */
export const authRouter = Router();

authRouter.get("/config", async (_req, res) => {
  res.json(await auth.authConfig());
});

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json({ user: await auth.getMe(req.auth!.userId) });
});
