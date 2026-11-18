import { SectionLabel } from "@/components/common/section-label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Section, SectionIntro } from "./frame";

const FAQS = [
  {
    q: "Does Hotfix push code to my main branch?",
    a: "Never. It commits to a hotfix/* branch and opens a pull request. You (or your CI and branch protection) decide what gets merged. Tapping Merge squash-merges the PR through the GitHub API like any other merge.",
  },
  {
    q: "What does it cost to run?",
    a: "Hotfix is free and MIT licensed. You pay your model provider for the tokens a diagnosis uses, typically a few cents per incident with Claude or GPT and nothing with a local model. Repeat errors are grouped, so a noisy bug is diagnosed once.",
  },
  {
    q: "What if the AI is wrong?",
    a: "Patches are applied to your real files before a PR is opened. If an edit doesn't fit, the model gets one repair attempt; otherwise you get the diagnosis and manual steps instead of a broken PR. Every diagnosis comes with a confidence score, and config problems are reported without a code change.",
  },
  {
    q: "Which languages and frameworks work?",
    a: "Anything that prints a stack trace. Node, Next.js, Bun, Python and Go are parsed natively, and Sentry events work for any SDK. Monorepos are supported with a per-project app root.",
  },
  {
    q: "Do I need a public URL?",
    a: "No. The CLI, Docker pipe and Telegram buttons all work on a laptop. Vercel and Sentry need to reach your instance, so for those a small VPS, Railway or Fly works well.",
  },
  {
    q: "Is my code sent anywhere?",
    a: "Only the few files involved in a stack trace, and only to the model provider you configured. Nothing is sent to us.",
  },
];

export function Faq() {
  return (
    <Section id="faq" index="07">
      <div className="px-6 py-20 sm:px-12">
        <SectionIntro
          center
          label={<SectionLabel>FAQ</SectionLabel>}
          title="Questions, answered."
        />
        <Accordion type="single" collapsible className="mx-auto mt-12 max-w-[680px] space-y-2">
          {FAQS.map((f) => (
            <AccordionItem
              key={f.q}
              value={f.q}
              className="border border-border bg-card px-5 data-[state=open]:border-border-strong"
            >
              <AccordionTrigger className="py-4 text-left text-[15px] font-normal hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </Section>
  );
}
