import { type Diagnosis, plainDashes } from "@hotfix/shared";
import type { ResolvedLlmConfig } from "../settings/settings.service";
import { AnthropicLlm } from "./anthropic";
import { OpenAiCompatibleLlm } from "./openai";
import type { DiagnoseRequest, LlmClient } from "./types";
import { LlmError } from "./types";

export * from "./types";

/** Appended to every system prompt, so all model text matches the product's voice. */
export const STYLE_RULE =
  "Writing style for all prose you return: plain, direct sentences. Never use em dashes or en dashes; use a comma, a colon, parentheses or a new sentence instead.";

function withStyle(req: DiagnoseRequest): DiagnoseRequest {
  return { ...req, system: `${req.system}\n\n${STYLE_RULE}` };
}

/**
 * Clean the prose a diagnosis carries. Code is left alone: patch edits must apply byte for
 * byte, and evidence excerpts are checked verbatim against the repository.
 */
export function cleanDiagnosis(d: Diagnosis): Diagnosis {
  return {
    ...d,
    title: plainDashes(d.title),
    summary: plainDashes(d.summary),
    rootCause: plainDashes(d.rootCause),
    manualSteps: d.manualSteps.map(plainDashes),
    evidence: d.evidence.map((e) => ({ ...e, claim: plainDashes(e.claim) })),
    fix: d.fix ? { ...d.fix, explanation: plainDashes(d.fix.explanation) } : null,
  };
}

/** Prose answers may contain fenced code; only the text outside the fences is cleaned. */
export function cleanAnswer(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) => (i % 2 === 1 ? part : plainDashes(part)))
    .join("");
}

function styled(inner: LlmClient): LlmClient {
  return {
    provider: inner.provider,
    model: inner.model,
    ping: () => inner.ping(),
    async diagnose(req) {
      const res = await inner.diagnose(withStyle(req));
      return { ...res, diagnosis: cleanDiagnosis(res.diagnosis) };
    },
    async chat(req) {
      const res = await inner.chat(withStyle(req));
      return { ...res, text: cleanAnswer(res.text) };
    },
  };
}

export function createLlmClient(config: ResolvedLlmConfig): LlmClient {
  if (config.provider === "anthropic") {
    if (!config.apiKey) throw new LlmError("Missing Anthropic API key");
    return styled(new AnthropicLlm(config.model, config.apiKey, config.baseUrl));
  }
  return styled(
    new OpenAiCompatibleLlm(config.provider, config.model, config.apiKey, config.baseUrl),
  );
}
