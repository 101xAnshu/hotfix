import { prisma, type WorkspaceSettings } from "@hotfix/db";
import {
  type GithubSettingsDTO,
  type GithubSettingsInput,
  type LlmProvider,
  type LlmSettingsDTO,
  type LlmSettingsInput,
  maskSecret,
} from "@hotfix/shared";
import { decrypt, encrypt } from "../../lib/crypto";
import { badRequest } from "../../lib/errors";
import { GithubClient } from "../github/github.client";
import { createLlmClient } from "../llm";

async function getRow(workspaceId: string): Promise<WorkspaceSettings> {
  return prisma.workspaceSettings.upsert({
    where: { workspaceId },
    create: { workspaceId },
    update: {},
  });
}

export function toLlmDTO(s: WorkspaceSettings): LlmSettingsDTO {
  return {
    provider: s.llmProvider,
    model: s.llmModel,
    baseUrl: s.llmBaseUrl,
    hasApiKey: !!s.llmApiKeyEnc,
    apiKeyPreview: s.llmApiKeyHint,
  };
}

export function toGithubDTO(s: WorkspaceSettings): GithubSettingsDTO {
  return { hasToken: !!s.githubTokenEnc, tokenPreview: s.githubTokenHint, login: s.githubLogin };
}

export async function getSettings(workspaceId: string) {
  const row = await getRow(workspaceId);
  return { llm: toLlmDTO(row), github: toGithubDTO(row) };
}

export async function updateLlmSettings(
  workspaceId: string,
  input: LlmSettingsInput,
): Promise<LlmSettingsDTO> {
  const current = await getRow(workspaceId);
  const providerChanged = current.llmProvider && current.llmProvider !== input.provider;
  const apiKey = input.apiKey?.trim();
  const keepKey = !apiKey && !providerChanged;

  if (!apiKey && !keepKey && input.provider !== "openai_compatible") {
    throw badRequest("Add an API key for this provider");
  }
  if (input.provider === "openai_compatible" && !input.baseUrl) {
    throw badRequest(
      "Base URL is required for OpenAI-compatible providers (e.g. http://localhost:11434/v1)",
    );
  }

  const row = await prisma.workspaceSettings.update({
    where: { workspaceId },
    data: {
      llmProvider: input.provider,
      llmModel: input.model,
      llmBaseUrl: input.baseUrl || null,
      ...(apiKey
        ? { llmApiKeyEnc: encrypt(apiKey), llmApiKeyHint: maskSecret(apiKey) }
        : keepKey
          ? {}
          : { llmApiKeyEnc: null, llmApiKeyHint: null }),
    },
  });
  return toLlmDTO(row);
}

export async function clearLlmSettings(workspaceId: string): Promise<LlmSettingsDTO> {
  await getRow(workspaceId);
  const row = await prisma.workspaceSettings.update({
    where: { workspaceId },
    data: {
      llmProvider: null,
      llmModel: null,
      llmBaseUrl: null,
      llmApiKeyEnc: null,
      llmApiKeyHint: null,
    },
  });
  return toLlmDTO(row);
}

export async function updateGithubSettings(
  workspaceId: string,
  input: GithubSettingsInput,
): Promise<GithubSettingsDTO> {
  const token = input.token?.trim();
  if (!token) throw badRequest("Paste a GitHub token");
  const login = await new GithubClient(token).getLogin().catch(() => {
    throw badRequest("GitHub rejected this token. Check that it is valid and not expired.");
  });
  await getRow(workspaceId);
  const row = await prisma.workspaceSettings.update({
    where: { workspaceId },
    data: {
      githubTokenEnc: encrypt(token),
      githubTokenHint: maskSecret(token),
      githubLogin: login,
    },
  });
  return toGithubDTO(row);
}

export async function clearGithubSettings(workspaceId: string): Promise<GithubSettingsDTO> {
  await getRow(workspaceId);
  const row = await prisma.workspaceSettings.update({
    where: { workspaceId },
    data: { githubTokenEnc: null, githubTokenHint: null, githubLogin: null },
  });
  return toGithubDTO(row);
}

export interface ResolvedLlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string | null;
  baseUrl: string | null;
}

/** Decrypted credentials for internal use by the pipeline. Never return these over HTTP. */
export async function getSecrets(
  workspaceId: string,
): Promise<{ llm: ResolvedLlmConfig | null; githubToken: string | null }> {
  const row = await getRow(workspaceId);
  const llm =
    row.llmProvider && row.llmModel && (row.llmApiKeyEnc || row.llmProvider === "openai_compatible")
      ? {
          provider: row.llmProvider,
          model: row.llmModel,
          apiKey: row.llmApiKeyEnc ? decrypt(row.llmApiKeyEnc) : null,
          baseUrl: row.llmBaseUrl,
        }
      : null;
  return { llm, githubToken: row.githubTokenEnc ? decrypt(row.githubTokenEnc) : null };
}

export async function testLlm(
  workspaceId: string,
): Promise<{ ok: true; model: string; latencyMs: number }> {
  const { llm } = await getSecrets(workspaceId);
  if (!llm) throw badRequest("Configure an AI provider first");
  const started = Date.now();
  try {
    await createLlmClient(llm).ping();
  } catch (err) {
    throw badRequest(`Provider check failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  return { ok: true, model: llm.model, latencyMs: Date.now() - started };
}

export async function testGithubRepo(workspaceId: string, owner: string, repo: string) {
  const { githubToken } = await getSecrets(workspaceId);
  if (!githubToken) throw badRequest("Connect GitHub first");
  try {
    const info = await new GithubClient(githubToken).getRepo(owner, repo);
    return {
      ok: true,
      defaultBranch: info.defaultBranch,
      canPush: info.canPush,
      private: info.private,
    };
  } catch {
    throw badRequest(`Can't access ${owner}/${repo} with this token`);
  }
}
