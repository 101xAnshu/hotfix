import { INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { PixelField } from "./iso/pixels";
import { IslandScene } from "./iso/scenes";
import { Container, Cta } from "./ui";

/** Square pixel moon with craters. */
function Moon({ className }: { className?: string }) {
  const rows = [
    "..wwww..",
    ".wwwwgw.",
    "wwgwwwww",
    "wwwwwwww",
    "wwwwwgww",
    "wgwwwwww",
    ".wwwgww.",
    "..wwww..",
  ];
  return (
    <svg viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden className={className}>
      {rows.flatMap((r, y) =>
        [...r].map((c, x) =>
          c === "." ? null : (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width="1.02"
              height="1.02"
              fill={c === "w" ? "#f3ecd2" : "#cfc6a8"}
            />
          ),
        ),
      )}
    </svg>
  );
}

export function Hero() {
  return (
    <section
      className="night relative overflow-hidden"
      style={{
        // stepped, banded sky instead of a smooth gradient
        background:
          "linear-gradient(#04070f 0 14%, #060a14 14% 30%, #080d1a 30% 48%, #0a1121 48% 66%, #0c1428 66% 100%)",
      }}
    >
      <PixelField seed={4} count={46} tones={["#f3ecd2", "#ffffff", "#8fd0ff"]} sizes={[4, 6]} />
      <Moon className="absolute top-[52%] right-[6%] size-12 sm:top-20 sm:right-[9%] sm:size-20" />
      <Container className="relative flex flex-col items-center pt-16 text-center sm:pt-20">
        <div className="mb-7 inline-flex items-center gap-2 bg-white/[0.05] py-1 pr-3 pl-1 text-[12.5px] text-muted-foreground shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
          <span className="bg-[#3eeba3] px-1.5 py-0.5 font-pixel text-[11px] text-[#03140c]">
            03:12
          </span>
          Self-healing for production · open source · bring your own key
        </div>
        <h1 className="max-w-[860px] text-[42px] leading-[1.02] font-medium tracking-[-0.045em] text-balance sm:text-[68px]">
          Prod breaks at 3am.
          <span className="mt-1 block font-pixel font-normal tracking-[-0.03em] text-[#3eeba3]">
            The fix PR lands at 3:01.
          </span>
        </h1>
        <p className="mt-6 max-w-[560px] text-[16.5px] leading-relaxed text-pretty text-muted-foreground">
          Hotfix reads the error, finds the root cause in your code and opens a pull request in
          under a minute. You merge it with one tap from your phone, whenever you wake up.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2.5">
          <Cta href="/signup" arrow>
            Start free
          </Cta>
          <CopyCommand command={INSTALL_CMD} className="max-w-full" />
        </div>
      </Container>
      <div className="relative mx-auto mt-10 w-full max-w-[880px] px-2 pb-16">
        <IslandScene />
      </div>
    </section>
  );
}
