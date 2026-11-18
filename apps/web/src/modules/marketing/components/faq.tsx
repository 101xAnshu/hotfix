import { SectionLabel } from "@/components/common/section-label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQS = [
  {
    q: "Does Hotfix push code to my main branch?",
    a: "Never. It commits to a hotfix/* branch and opens a pull request. You (or your CI + branch protection) decide what gets merged. Tapping Merge in Telegram squash-merges the PR through the GitHub API like any other merge.",
  },
  {
    q: "What does it cost to run?",
    a: "Hotfix itself is free and MIT-licensed. You pay your model provider for the tokens a diagnosis uses — typically a few cents per incident with Claude or GPT, and $0 with a local model through Ollama. Repeat errors are grouped, so a noisy bug is diagnosed once.",
  },
  {
    q: "What if the AI is wrong?",
    a: "Every patch is validated against your real files before a PR is opened; if the edit doesn't apply cleanly the model gets one repair attempt, otherwise you get the diagnosis and manual steps instead of a broken PR. Each diagnosis carries a confidence score, and environmental problems (missing env vars, outages) are reported without a code change.",
  },
  {
    q: "Which languages and frameworks work?",
    a: "Anything that prints a stack trace: Node, Next.js, Bun, Deno, Python and Go are parsed natively, and Sentry events work for any SDK. Monorepos are supported via a per-project path prefix.",
  },
  {
    q: "Do I need a public URL?",
    a: "No. Telegram buttons use long polling, so they work on a laptop. You only need a public URL if Vercel or Sentry have to reach your instance — a small VPS, Railway or Fly works great.",
  },
  {
    q: "Is my code sent anywhere?",
    a: "Only the handful of files involved in a stack trace, and only to the model provider you configured. Nothing is sent to us — there is no us.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="border-b border-border">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-24 md:grid-cols-[1fr_1.6fr]">
        <div>
          <SectionLabel>FAQ</SectionLabel>
          <h2 className="heading-section mt-5 text-[34px] sm:text-[44px]">Questions, answered.</h2>
        </div>
        <Accordion type="single" collapsible className="border-t border-border">
          {FAQS.map((f) => (
            <AccordionItem key={f.q} value={f.q} className="border-b border-border">
              <AccordionTrigger className="py-5 text-left text-[16px] font-normal hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-[15px] leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
