import { HOSTED } from "@/lib/hosted";
import { GROUPS, href } from "@/modules/docs/nav";

const SITE = "https://usehotfix.com";

/** A plain-text map of the hosted site for LLMs (llmstxt.org). A self-hosted instance has none. */
export function GET() {
  if (!HOSTED) return new Response("Not found", { status: 404 });

  const docs = GROUPS.map(
    (g) =>
      `## ${g.title}\n\n` +
      g.pages.map((p) => `- [${p.title}](${SITE}${href(p.slug)}): ${p.description}`).join("\n"),
  );

  const body = [
    "# Hotfix",
    "> Production errors, fixed with proof. Hotfix is an open-source AI on-call engineer: it reproduces a production error, finds the root cause in your code, proves the fix with a regression test that fails on the commit production ran and passes with the patch, then opens a pull request. A person reviews and merges it; Hotfix never merges on its own. Run it hosted at usehotfix.com or self-host it with Docker Compose. Bring your own model key.",
    `- Source code (Apache 2.0): https://github.com/101xAnshu/hotfix\n- CLI: https://www.npmjs.com/package/hotfix-cli\n- Pricing: ${SITE}/pricing`,
    ...docs,
    `## Optional\n\n- [Terms](${SITE}/terms)\n- [Privacy](${SITE}/privacy)\n- [Refunds](${SITE}/refunds)`,
  ].join("\n\n");

  return new Response(`${body}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
