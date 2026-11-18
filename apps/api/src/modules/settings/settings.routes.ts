import { githubSettingsSchema, llmSettingsSchema } from "@hotfix/shared";
import { Router } from "express";
import { z } from "zod";
import { parseBody, parseQuery, workspaceId } from "../../lib/http";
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

settingsRouter.put("/github", async (req, res) => {
  res.json({
    github: await settings.updateGithubSettings(
      workspaceId(req),
      parseBody(githubSettingsSchema, req),
    ),
  });
});

settingsRouter.delete("/github", async (req, res) => {
  res.json({ github: await settings.clearGithubSettings(workspaceId(req)) });
});

settingsRouter.get("/github/repo-check", async (req, res) => {
  const { owner, repo } = parseQuery(
    z.object({ owner: z.string().min(1), repo: z.string().min(1) }),
    req,
  );
  res.json(await settings.testGithubRepo(workspaceId(req), owner, repo));
});
