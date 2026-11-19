import { CheckIcon } from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/common/logo";
import { BrandLogo } from "./brand-logo";
import { Container, Eyebrow } from "./ui";

const BANDS = [
  "#0c1428",
  "#191c3c",
  "#2e2149",
  "#4c2850",
  "#753350",
  "#a8454b",
  "#d9654a",
  "#f59a5a",
  "#ffc583",
  "#ffe3b8",
  "#fff3df",
];

/** Pixel sun: a stepped half-disc that rises out of the banded sky. */
function Sun() {
  const R = 11;
  const cells: { x: number; y: number; c: string }[] = [];
  for (let y = -R; y <= 0; y++)
    for (let x = -R; x <= R; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (d <= R)
        cells.push({
          x: x + R,
          y: y + R,
          c: d < R - 4 ? "#fff1b8" : d < R - 1.6 ? "#ffd166" : "#ffb53a",
        });
    }
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${R * 2 + 1} ${R + 1}`}
      shapeRendering="crispEdges"
      className="absolute bottom-0 left-1/2 w-[260px] -translate-x-1/2 sm:w-[340px]"
    >
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width="1.02" height="1.02" fill={c.c} />
      ))}
    </svg>
  );
}

export function Sunrise() {
  return (
    <div aria-hidden className="relative">
      {BANDS.map((c, i) => (
        <div key={c} style={{ background: c, height: 10 + i * 2 }} />
      ))}
      <Sun />
    </div>
  );
}

function Phone() {
  return (
    <div className="px-shadow mx-auto w-full max-w-[340px] bg-[#0c0c0e] p-2.5">
      <div className="bg-[#f6f3ee]">
        {/* chat header */}
        <div className="flex items-center gap-3 bg-white px-4 py-3 shadow-[0_2px_0_0_#e9e4da]">
          <span className="flex size-9 items-center justify-center bg-[#0c0c0e]">
            <LogoMark className="size-5 text-[#3eeba3]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-medium">Hotfix</div>
            <div className="text-[12px] text-[#8a8a92]">bot · acme-shop</div>
          </div>
          <span className="font-pixel text-[12px] text-[#8a8a92]">07:40</span>
        </div>

        <div className="space-y-3 px-3.5 py-4">
          <div className="text-center font-pixel text-[11px] tracking-wider text-[#a3a3a3] uppercase">
            While you slept
          </div>
          <div className="bg-white p-3.5 text-[13.5px] leading-relaxed shadow-[3px_3px_0_0_#e3ddd0]">
            <div className="flex items-center gap-2 font-medium">
              <span className="size-2.5 bg-[#ff5a47]" /> HF-03K · checkout crashed
            </div>
            <p className="mt-1.5 text-[#55555d]">
              214 events since 03:12. <b className="font-medium text-[#0c0c0e]">reduce()</b> has no
              initial value in <span className="font-mono text-[12.5px]">cart.ts:18</span>.
            </p>
            <div className="mt-2 flex items-center gap-2 font-mono text-[12px]">
              <span className="text-[#0a8a56]">+1</span>
              <span className="text-[#d93f36]">−1</span>
              <span className="text-[#8a8a92]">· 94% confident</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <span className="flex h-9 items-center justify-center bg-[#22d68c] text-[13px] font-medium text-[#03140c] shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.15)]">
                Merge PR #318
              </span>
              <span className="flex h-9 items-center justify-center bg-[#efece6] text-[13px] shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.06)]">
                View diff
              </span>
            </div>
          </div>
          <div className="ml-auto w-fit bg-[#d8f8e8] px-3 py-2 text-[13px] shadow-[3px_3px_0_0_#bfe9d3]">
            Merge PR #318
          </div>
          <div className="flex items-center gap-2 bg-white p-3 text-[13px] shadow-[3px_3px_0_0_#e3ddd0]">
            <span className="flex size-5 items-center justify-center bg-[#22d68c] text-[#03140c]">
              <CheckIcon className="size-3" weight="bold" />
            </span>
            Merged into <span className="font-mono text-[12.5px]">main</span> · resolved
          </div>
        </div>
      </div>
    </div>
  );
}

const POINTS = [
  "The diagnosis, the diff and a confidence score in one message",
  "Merge and Dismiss buttons that work from the lock screen",
  "Branch protection and required checks still apply",
];

export function Dawn() {
  return (
    <section>
      <Sunrise />
      <div className="bg-[linear-gradient(#fff3df,#ffffff_60%)] pt-20 pb-28">
        <Container className="grid grid-cols-[minmax(0,1fr)] items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="max-w-[500px]">
            <Eyebrow className="text-[#c2554a]">07:40 · good morning</Eyebrow>
            <h2 className="mt-4 text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
              You wake up to one message, not forty.
            </h2>
            <p className="mt-5 text-[15.5px] leading-relaxed text-pretty text-muted-foreground">
              Hotfix sends the fix to the chat you already check first thing. Read it, tap Merge, go
              make coffee.
            </p>
            <ul className="mt-8 space-y-3">
              {POINTS.map((p) => (
                <li key={p} className="flex items-start gap-3 text-[14.5px]">
                  <span aria-hidden className="mt-[7px] size-2 shrink-0 bg-[#22d68c]" />
                  {p}
                </li>
              ))}
            </ul>
            <div className="mt-9 flex items-center gap-4">
              <span className="text-[13px] text-faint">Lands in</span>
              <div className="flex gap-2">
                {(["telegram", "slack", "discord"] as const).map((n) => (
                  <span key={n} className="px-slot flex size-11 items-center justify-center">
                    <BrandLogo name={n} className="size-[22px]" title={n} />
                  </span>
                ))}
              </div>
            </div>
          </div>
          <Phone />
        </Container>
      </div>
    </section>
  );
}
