import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Container, SectionHead } from "./ui";

const FAQS = [
  {
    q: "Does Hotfix push code to my main branch?",
    a: "Never. It commits to a hotfix/* branch and opens a pull request. You, your CI and your branch protection decide what gets merged. Tapping Merge squash-merges the PR through the GitHub API like any other merge.",
  },
  {
    q: "What does it cost to run?",
    a: "Hotfix is free and MIT licensed. You pay your model provider for the tokens a diagnosis uses, usually a few cents per incident with Claude or GPT, and nothing with a local model. Repeat errors are grouped, so a noisy bug is diagnosed once.",
  },
  {
    q: "What if the AI is wrong?",
    a: "Patches are applied to your real files before a PR is opened. If an edit doesn't fit, the model gets one repair attempt; otherwise you get the diagnosis and manual steps instead of a broken PR. Every diagnosis has a confidence score, and config problems are reported without a code change.",
  },
  {
    q: "Which languages and frameworks work?",
    a: "Anything that prints a stack trace. Node, Next.js, Bun, Python and Go are parsed natively, and Sentry events work for any SDK. Monorepos are supported with a per-project app root.",
  },
  {
    q: "Do I need a public URL?",
    a: "No. The CLI, the Docker pipe and Telegram buttons all work on a laptop. Vercel and Sentry need to reach your instance, so for those a small VPS, Railway or Fly works well.",
  },
  {
    q: "Is my code sent anywhere?",
    a: "Only the few files involved in a stack trace, and only to the model provider you configured. Nothing is sent to us.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="bg-[#f4f4f2] py-24">
      <Container className="grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <SectionHead
          className="lg:sticky lg:top-24 lg:self-start"
          align="left"
          title="Questions you might have."
          body="Something else? Open an issue on GitHub and we'll answer it."
        />
        <Accordion type="single" collapsible defaultValue={FAQS[0]!.q} className="flex flex-col">
          {FAQS.map((f) => (
            <AccordionItem key={f.q} value={f.q} className="border-b border-border first:border-t">
              <AccordionTrigger className="py-5 text-left text-[15px] font-medium tracking-[-0.01em] hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-[14px] leading-relaxed text-pretty text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Container>
    </section>
  );
}
