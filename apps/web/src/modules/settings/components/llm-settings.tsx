"use client";

import {
  DEFAULT_MODELS,
  LLM_PROVIDER_LABELS,
  LLM_PROVIDERS,
  type LlmProvider,
} from "@hotfix/shared";
import { LightningIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useClearLlm, useSettings, useTestLlm, useUpdateLlm } from "../hooks/use-settings";
import { SettingsCard } from "./settings-card";

const MODEL_SUGGESTIONS: Record<LlmProvider, string[]> = {
  anthropic: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2"],
  openai: ["gpt-5.1", "gpt-5", "gpt-5-mini"],
  openrouter: [
    "anthropic/claude-opus-5-5",
    "anthropic/claude-sonnet-5-5",
    "openai/gpt-5.1",
    "qwen/qwen3-coder",
    "deepseek/deepseek-chat",
  ],
  openai_compatible: ["qwen3-coder", "qwen2.5-coder:32b", "deepseek-r1", "llama3.3"],
};

const KEY_HINT: Record<LlmProvider, React.ReactNode> = {
  anthropic: (
    <>
      Create one at{" "}
      <a
        href="https://console.anthropic.com/settings/keys"
        target="_blank"
        rel="noreferrer"
        className="text-mint hover:underline"
      >
        console.anthropic.com
      </a>
      .
    </>
  ),
  openai: (
    <>
      Create one at{" "}
      <a
        href="https://platform.openai.com/api-keys"
        target="_blank"
        rel="noreferrer"
        className="text-mint hover:underline"
      >
        platform.openai.com
      </a>
      .
    </>
  ),
  openrouter: (
    <>
      Create one at{" "}
      <a
        href="https://openrouter.ai/settings/keys"
        target="_blank"
        rel="noreferrer"
        className="text-mint hover:underline"
      >
        openrouter.ai
      </a>{" "}
      — one key, hundreds of models.
    </>
  ),
  openai_compatible: "Optional for local servers like Ollama or LM Studio.",
};

export function LlmSettings() {
  const { data } = useSettings();
  const update = useUpdateLlm();
  const test = useTestLlm();
  const clear = useClearLlm();
  const [provider, setProvider] = useState<LlmProvider>("anthropic");
  const [model, setModel] = useState(DEFAULT_MODELS.anthropic);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");

  useEffect(() => {
    if (!data?.llm.provider) return;
    setProvider(data.llm.provider);
    setModel(data.llm.model ?? DEFAULT_MODELS[data.llm.provider]);
    setBaseUrl(data.llm.baseUrl ?? "");
  }, [data?.llm.provider, data?.llm.model, data?.llm.baseUrl]);

  const saved = data?.llm;
  const sameProvider = saved?.provider === provider;

  function pick(p: LlmProvider) {
    setProvider(p);
    setModel(saved?.provider === p && saved.model ? saved.model : DEFAULT_MODELS[p]);
    if (p === "openai_compatible" && !baseUrl) setBaseUrl("http://localhost:11434/v1");
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    update.mutate(
      { provider, model, apiKey: apiKey || undefined, baseUrl: baseUrl || "" },
      { onSuccess: () => setApiKey("") },
    );
  }

  return (
    <SettingsCard
      title="AI provider"
      description="Bring your own key. It's encrypted at rest and only used to diagnose your incidents."
      badge={
        saved?.provider
          ? `${LLM_PROVIDER_LABELS[saved.provider].split(" ")[0]} · ${saved.model}`
          : "Not configured"
      }
      ok={!!saved?.provider}
    >
      <form onSubmit={save}>
        <FieldGroup>
          <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
            {LLM_PROVIDERS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => pick(p)}
                className={cn(
                  "rounded-lg bg-white/[0.03] shadow-[0_0_0_1px_rgb(255_255_255/0.05)] px-4 py-3 text-left transition-colors hover:bg-muted",
                  provider === p && "bg-mint/10 outline outline-1 -outline-offset-1 outline-mint",
                )}
              >
                <div className="text-sm">{LLM_PROVIDER_LABELS[p].split(" (")[0]}</div>
                <div className="mt-0.5 font-mono text-[10.5px] text-faint">
                  {p === "openai_compatible" ? "Ollama · LM Studio · vLLM" : DEFAULT_MODELS[p]}
                </div>
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="llm-model">Model</FieldLabel>
              <Input
                id="llm-model"
                list="llm-models"
                className="font-mono"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
              <datalist id="llm-models">
                {MODEL_SUGGESTIONS[provider].map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <FieldDescription>
                Bigger models find subtler bugs; smaller ones are cheaper per incident.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="llm-key">API key</FieldLabel>
              <Input
                id="llm-key"
                type="password"
                autoComplete="off"
                className="font-mono"
                placeholder={
                  sameProvider && saved?.apiKeyPreview ? `${saved.apiKeyPreview} (saved)` : "sk-…"
                }
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
              <FieldDescription>{KEY_HINT[provider]}</FieldDescription>
            </Field>
          </div>
          {(provider === "openai_compatible" ||
            provider === "openrouter" ||
            provider === "anthropic" ||
            provider === "openai") && (
            <Field>
              <FieldLabel htmlFor="llm-base">
                Base URL{" "}
                {provider !== "openai_compatible" && <span className="text-faint">(optional)</span>}
              </FieldLabel>
              <Input
                id="llm-base"
                className="font-mono"
                placeholder={
                  provider === "openai_compatible"
                    ? "http://localhost:11434/v1"
                    : "Use the provider default"
                }
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
              {provider === "openai_compatible" && (
                <FieldDescription>
                  When Hotfix runs in Docker, use{" "}
                  <code className="font-mono">http://host.docker.internal:11434/v1</code> to reach
                  Ollama on your machine.
                </FieldDescription>
              )}
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={update.isPending || !model}>
              {update.isPending && <Spinner />} Save
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => test.mutate()}
              disabled={!saved?.provider || test.isPending}
            >
              {test.isPending ? <Spinner /> : <LightningIcon />} Test connection
            </Button>
            {saved?.provider && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => clear.mutate()}
                disabled={clear.isPending}
              >
                Remove
              </Button>
            )}
          </div>
        </FieldGroup>
      </form>
    </SettingsCard>
  );
}
