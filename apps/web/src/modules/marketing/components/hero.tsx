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
      <Moon className="absolute top-12 right-[5%] hidden size-14 opacity-90 lg:block" />
      <Container className="relative grid grid-cols-[minmax(0,1fr)] items-center gap-6 pt-16 pb-10 lg:min-h-[620px] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-4 lg:pt-12">
        <div className="relative z-10 flex flex-col items-start">
          <div className="mb-7 inline-flex items-center gap-2 bg-white/[0.05] py-1 pr-3 pl-1 text-[12.5px] text-muted-foreground shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
            <span className="bg-[#3eeba3] px-1.5 py-0.5 font-pixel text-[11px] text-[#03140c]">
              MIT
            </span>
            Open source · bring your own key
          </div>
          <h1 className="text-[44px] leading-[1.02] font-medium tracking-[-0.045em] text-balance sm:text-[60px]">
            Bugs that fix themselves.
            <span className="mt-2 block font-pixel font-normal tracking-[-0.03em] text-[#3eeba3]">
              You just tap merge.
            </span>
          </h1>
          <p className="mt-6 max-w-[460px] text-[16.5px] leading-relaxed text-pretty text-muted-foreground">
            Hotfix reads your production errors, finds the root cause in your code and opens a pull
            request with the fix. You review it on your phone and merge with one tap.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <Cta href="/signup" arrow>
              Start free
            </Cta>
            <CopyCommand command={INSTALL_CMD} className="max-w-full" />
          </div>
        </div>
        <div className="relative -mx-5 sm:-mx-8 lg:mx-0 lg:-mr-28">
          <IslandScene />
        </div>
      </Container>
    </section>
  );
}
