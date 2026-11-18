import { Router } from "express";
import { workspaceId } from "../../lib/http";
import { requireAuth } from "../../middleware/auth";
import { getOverview } from "./stats.service";

export const statsRouter = Router();
statsRouter.use(requireAuth);

statsRouter.get("/overview", async (req, res) => {
  const days = Math.min(90, Math.max(1, Number(req.query.days ?? 14) || 14));
  res.json({ stats: await getOverview(workspaceId(req), days) });
});
