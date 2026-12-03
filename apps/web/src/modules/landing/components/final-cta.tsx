import { DOCS_URL } from "@/modules/marketing/constants";
import { ButtonLink, Container } from "./ui";

export function FinalCta() {
  return (
    <section className="relative overflow-hidden l-rule py-40 max-sm:py-24">
      {/* A soft mint glow behind the last ask. */}
      <div
        aria-hidden
        className="absolute top-1/2 left-1/2 h-[360px] w-[720px] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgb(62_235_163/0.13),transparent)]"
      />
      <Container className="relative flex flex-col items-center text-center">
        <h2 className="text-[36px] leading-[1.08] font-[450] tracking-[-0.03em] md:text-[56px] md:leading-[60px]">
          Put Hotfix on call.
        </h2>
        <p className="mt-4 text-[16px] leading-[26px] text-[var(--l-dim)]">
          MIT licensed. Runs on your server with your model key.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/login">Get started</ButtonLink>
          <ButtonLink href={DOCS_URL} variant="secondary">
            Read the docs
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}
