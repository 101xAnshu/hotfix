import { INSTALL_CMD } from "../constants";
import { BrandLogo, type BrandName } from "./brand-logo";
import { CopyCommand } from "./copy-command";
import { PixelField } from "./iso/pixels";
import { IslandScene } from "./iso/scenes";
import { Container, Cta } from "./ui";

const STACK: BrandName[] = ["vercel", "sentry", "docker", "github", "telegram"];

export function Hero() {
  return (
    <section
      className="night relative overflow-hidden"
      style={{
        // stepped, banded sky instead of a smooth gradient
        background:
          "linear-gradient(#04070f 0 18%, #060a14 18% 38%, #080d1a 38% 60%, #0a1121 60% 82%, #0c1428 82% 100%)",
      }}
    >
      <PixelField seed={4} count={40} tones={["#f3ecd2", "#ffffff", "#8fd0ff"]} sizes={[4, 6]} />
      <Container className="relative grid grid-cols-[minmax(0,1fr)] items-center gap-4 pt-16 pb-14 lg:min-h-[600px] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-0 lg:py-10">
        <div className="relative z-10 flex flex-col items-start">
          <h1 className="text-[36px] leading-[1.06] font-medium tracking-[-0.04em] sm:text-[48px] lg:whitespace-nowrap">
            <span className="block font-pixel font-normal tracking-[-0.02em] text-[#3eeba3]">
              Production errors,
            </span>
            <span className="block">turned into fix PRs.</span>
          </h1>
          <p className="mt-5 max-w-[420px] text-[15.5px] leading-relaxed text-pretty text-muted-foreground">
            Hotfix reads the stack trace, finds the root cause in your code and opens a pull request
            with the fix. You review it and merge from your phone.
          </p>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <Cta href="/signup" arrow>
              Start free
            </Cta>
            <CopyCommand command={INSTALL_CMD} className="max-w-full" />
          </div>

          <div className="mt-12 hidden w-full max-w-[460px] sm:flex items-center justify-between gap-4 bg-white/[0.04] px-4 py-3.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)]">
            <div className="min-w-0">
              <div className="text-[13.5px] font-medium">Plugs into your stack</div>
              <div className="mt-0.5 text-[12.5px] text-muted-foreground">
                MIT licensed · bring your own key
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {STACK.map((n) => (
                <span
                  key={n}
                  className="flex size-8 items-center justify-center bg-[#f4f4f1] shadow-[inset_-2px_-2px_0_0_#c9c9c3]"
                >
                  <BrandLogo name={n} className="size-[18px]" title={n} />
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="relative -mx-5 sm:-mx-8 lg:mx-0 lg:-mr-36 lg:-ml-6">
          <IslandScene />
        </div>
      </Container>
    </section>
  );
}
