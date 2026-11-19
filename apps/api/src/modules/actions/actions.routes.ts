import { Router } from "express";
import { param } from "../../lib/http";
import { rateLimit } from "../../middleware/rate-limit";
import { describeAction, executeAction } from "./actions.service";

/** Public routes: the signed token *is* the authorization. */
export const actionsRouter = Router();
// Keyed by link, not IP: client IPs can't be trusted without a reverse proxy (see TRUST_PROXY).
actionsRouter.use(
  "/:token",
  rateLimit({ limit: 20, windowMs: 60_000, key: (req) => `action:${param(req, "token")}` }),
);

actionsRouter.get("/:token", async (req, res) => {
  res.json({ action: await describeAction(param(req, "token")) });
});

actionsRouter.post("/:token", async (req, res) => {
  res.json({ action: await executeAction(param(req, "token")) });
});
