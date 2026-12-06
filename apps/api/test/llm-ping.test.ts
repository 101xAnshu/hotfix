import { expect, test } from "bun:test";
import { OpenAiCompatibleLlm } from "../src/modules/llm/openai";

/** Records the paths asked for and answers like OpenRouter: /models is public, /key isn't. */
function fakeOpenRouter(validKey: string) {
  const paths: string[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    paths.push(url.pathname);
    const auth = new Headers(init?.headers).get("authorization");
    if (url.pathname.endsWith("/models")) return Response.json({ data: [] });
    if (auth !== `Bearer ${validKey}`)
      return Response.json({ error: { message: "User not found.", code: 401 } }, { status: 401 });
    return Response.json({ data: { label: "k" } });
  }) as typeof fetch;
  return { paths, fetchImpl };
}

test("an OpenRouter check fails on a wrong key", async () => {
  const f = fakeOpenRouter("sk-good");
  const llm = new OpenAiCompatibleLlm("openrouter", "m", "sk-bad", null, f.fetchImpl);
  await expect(llm.ping()).rejects.toThrow(/401/);
  expect(f.paths.at(-1)).toBe("/api/v1/key");
});

test("an OpenRouter check passes on the right key", async () => {
  const f = fakeOpenRouter("sk-good");
  const llm = new OpenAiCompatibleLlm("openrouter", "m", "sk-good", null, f.fetchImpl);
  await llm.ping();
});
