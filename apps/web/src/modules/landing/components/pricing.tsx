import { HOSTED_LIMITS, HOSTED_PRICES } from "@hotfix/shared";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { SELF_HOST_URL } from "@/modules/marketing/constants";
import { ButtonLink, Container, SectionHead } from "./ui";

const HOSTED_PLAN = [
  `Diagnoses, reproductions and fix PRs on up to ${HOSTED_LIMITS.projects} projects`,
  `Up to ${HOSTED_LIMITS.channels} alert channels on Slack, Discord, PagerDuty, webhooks and Telegram, with at most ${HOSTED_LIMITS.telegramChannels} on Telegram`,
  `${HOSTED_LIMITS.incidentsPerDay} new incidents and ${HOSTED_LIMITS.releasesPerDay} releases a day; repeats of known errors always count`,
  "Your own model and E2B keys, billed to you by those providers",
  "Access starts as soon as the payment goes through",
  "Cancel any time and keep access until the end of the month you paid for",
];

const SELF_HOSTED = [
  "The same software, Apache 2.0 licensed",
  "Runs on your server with Docker Compose",
  "No limits on projects, channels or incidents",
  "Your model key, or a local model with Ollama",
  "Nothing is sent to us",
];

function Plan({
  name,
  price,
  per,
  note,
  items,
  cta,
  featured,
}: {
  name: string;
  price: string;
  per?: string;
  note: string;
  items: string[];
  cta: React.ReactNode;
  featured?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border bg-[var(--l-surface)] p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]",
        featured ? "border-[#3eeba3]/45" : "border-[var(--l-line)]",
      )}
    >
      <p className="text-[14px] text-[var(--l-dim)]">{name}</p>
      <p className="mt-2 text-[40px] leading-none font-[450] tracking-[-0.03em] tabular-nums">
        {price}
        {per && <span className="text-[15px] tracking-normal text-[var(--l-dim)]"> / {per}</span>}
      </p>
      <p className="mt-2 text-[13px] text-[var(--l-dim)]">{note}</p>
      <ul className="mt-6 flex flex-1 flex-col gap-2.5">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-[14px] leading-6">
            <CheckIcon className="mt-1 size-4 shrink-0 text-[#3eeba3]" />
            <span className="text-[#cfcfcf]">{item}</span>
          </li>
        ))}
      </ul>
      <div className="mt-8">{cta}</div>
    </div>
  );
}

/**
 * Prices, on the landing page and at /pricing. Hosted builds only: a self-hosted instance has
 * nothing to sell.
 */
const INTRO =
  "One plan for the hosted service, billed monthly per workspace. Or run it yourself for free.";

/** `page`: the /pricing page, where this is the page's own heading. */
export function Pricing({ page = false }: { page?: boolean }) {
  return (
    <section id="pricing" className={cn("py-24 max-sm:py-20", !page && "l-rule")}>
      <Container>
        {page ? (
          <div className="mx-auto flex flex-col items-center text-center">
            <h1 className="text-[36px] leading-[1.1] font-[450] tracking-[-0.03em] md:text-[48px]">
              Pricing
            </h1>
            <p className="mt-3 max-w-[524px] text-[15px] leading-6 text-pretty text-[var(--l-dim)]">
              {INTRO}
            </p>
          </div>
        ) : (
          <SectionHead center title="Pricing" body={INTRO} />
        )}
        <div className="mx-auto mt-12 grid max-w-[880px] gap-4 md:grid-cols-2">
          <Plan
            featured
            name="Hosted at usehotfix.com"
            price={`$${HOSTED_PRICES.monthly}`}
            per="month"
            note="Per workspace, plus any tax shown at checkout. No free trial."
            items={HOSTED_PLAN}
            cta={
              <ButtonLink href="/login" className="w-full" cta="login:pricing">
                Get started
              </ButtonLink>
            }
          />
          <Plan
            name="Self-hosted"
            price="Free"
            note="You pay for your own server, model tokens and sandbox time."
            items={SELF_HOSTED}
            cta={
              <ButtonLink
                href={SELF_HOST_URL}
                variant="secondary"
                className="w-full"
                cta="self_host_docs:pricing"
              >
                Read the self-hosting docs
              </ButtonLink>
            }
          />
        </div>
        <p className="mx-auto mt-8 max-w-[640px] text-center text-[13px] leading-6 text-pretty text-[var(--l-dim)]">
          Payments are handled by Polar, the merchant of record, which also collects sales tax.
          Subscriptions renew every month until you cancel under Billing. See the{" "}
          <Link href="/refunds" className="text-[var(--l-text)] underline underline-offset-4">
            refund and cancellation policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="text-[var(--l-text)] underline underline-offset-4">
            terms
          </Link>
          .
        </p>
      </Container>
    </section>
  );
}
