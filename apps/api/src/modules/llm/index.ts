import type { ResolvedLlmConfig } from "../settings/settings.service";
import { AnthropicLlm } from "./anthropic";
import { OpenAiCompatibleLlm } from "./openai";
import { type LlmClient, LlmError } from "./types";

export * from "./types";

export function createLlmClient(config: ResolvedLlmConfig): LlmClient {
  if (config.provider === "anthropic") {
    if (!config.apiKey) throw new LlmError("Missing Anthropic API key");
    return new AnthropicLlm(config.model, config.apiKey, config.baseUrl);
  }
  return new OpenAiCompatibleLlm(config.provider, config.model, config.apiKey, config.baseUrl);
}
