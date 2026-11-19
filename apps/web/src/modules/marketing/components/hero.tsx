import { TerminalWindowIcon } from "@phosphor-icons/react/dist/ssr";
import { DOCS_URL, INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { PixelEdge, PixelField } from "./iso/pixels";
import { HeroScene } from "./iso/scenes";
import { Container, Cta } from "./ui";

export function Hero() {
  return (
    <section className="ink relative overflow-hidden">
      <PixelField seed={4} count={30} className="opacity-70" />
      {/* soft green glow under the art */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-[10%] right-[-10%] h-[620px] w-[820px] bg-[radial-gradient(closest-side,rgb(62_235_163/0.10),transparent)]"
      />
      <Container className="relative grid items-center gap-10 pt-16 pb-10 lg:min-h-[640px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:pt-20">
        <div className="relative z-10 flex flex-col">
          <a
            href={DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="mb-7 inline-flex w-fit items-center gap-2 bg-white/[0.05] py-1 pr-3 pl-1 text-[12.5px] text-muted-foreground shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)] transition-colors hover:text-foreground"
          >
            <span className="bg-[#3eeba3] px-1.5 py-0.5 font-pixel text-[11px] text-[#03140c]">
              MIT
            </span>
            Open source · bring your own key
          </a>
          <h1 className="text-[46px] leading-[0.98] font-medium tracking-[-0.045em] sm:text-[64px]">
            <span className="block font-pixel font-normal tracking-[-0.02em]">Errors in.</span>
            <span className="block">Fix PRs out.</span>
          </h1>
          <p className="mt-6 max-w-[440px] text-[16px] leading-relaxed text-pretty text-muted-foreground">
            Hotfix is an open-source on-call engineer. It reads your production errors, finds the
            root cause in your code, and opens a pull request you can merge from your phone.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Cta href="/signup" arrow>
              Start free
            </Cta>
            <CopyCommand command={INSTALL_CMD} className="max-w-full" />
          </div>

          <div className="mt-14 flex max-w-[460px] items-center gap-4 bg-white/[0.04] p-4 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)]">
            <TerminalWindowIcon className="size-5 shrink-0 text-[#3eeba3]" />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-medium">Fixing on localhost?</div>
              <p className="mt-0.5 text-[12.5px] leading-snug text-muted-foreground">
                Wrap your dev server with the CLI. Crashes become patches while you code.
              </p>
            </div>
            <a
              href={DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 bg-white/[0.06] px-2.5 py-1.5 text-[12.5px] transition-colors hover:bg-white/[0.1]"
            >
              CLI docs
            </a>
          </div>
        </div>

        <div className="relative -mx-5 sm:-mx-8 lg:mx-0 lg:-mr-24">
          <HeroScene />
        </div>
      </Container>
      <PixelEdge color="#ffffff" seed={21} />
    </section>
  );
}
