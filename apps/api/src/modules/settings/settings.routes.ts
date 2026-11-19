import { llmSettingsSchema } from "@hotfix/shared";
import { Router } from "express";
import { parseBody, workspaceId } from "../../lib/http";
import { requireAuth } from "../../middleware/auth";
import * as settings from "./settings.service";

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get("/", async (req, res) => {
  res.json(await settings.getSettings(workspaceId(req)));
});

settingsRouter.put("/llm", async (req, res) => {
  res.json({
    llm: await settings.updateLlmSettings(workspaceId(req), parseBody(llmSettingsSchema, req)),
  });
});

settingsRouter.delete("/llm", async (req, res) => {
  res.json({ llm: await settings.clearLlmSettings(workspaceId(req)) });
});

settingsRouter.post("/llm/test", async (req, res) => {
  res.json(await settings.testLlm(workspaceId(req)));
});
