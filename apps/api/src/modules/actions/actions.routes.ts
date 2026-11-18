import { Router } from "express";
import { param } from "../../lib/http";
import { rateLimit } from "../../middleware/rate-limit";
import { describeAction, executeAction } from "./actions.service";

/** Public routes: the signed token *is* the authorization. */
export const actionsRouter = Router();
actionsRouter.use(rateLimit({ limit: 30, windowMs: 60_000 }));

actionsRouter.get("/:token", async (req, res) => {
  res.json({ action: await describeAction(param(req, "token")) });
});

actionsRouter.post("/:token", async (req, res) => {
  res.json({ action: await executeAction(param(req, "token")) });
});
