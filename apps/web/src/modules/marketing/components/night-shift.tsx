import { cn } from "@/lib/utils";
import { BrandLogo, type BrandName } from "./brand-logo";
import { type IconName, PixelIcon } from "./pixel-icons";
import { Container } from "./ui";

const STOPS: {
  t: string;
  icon: IconName | BrandName;
  brand?: boolean;
  title: string;
  body: string;
  hot?: boolean;
}[] = [
  {
    t: "03:12:00",
    icon: "vercel",
    brand: true,
    title: "Caught",
    body: "A checkout error comes in from Vercel. Then 213 more.",
    hot: true,
  },
  {
    t: "03:12:01",
    icon: "chest",
    title: "Grouped",
    body: "Same fingerprint, so it's one incident, not 214 alerts.",
    hot: true,
  },
  {
    t: "03:13:40",
    icon: "claude",
    brand: true,
    title: "Diagnosed",
    body: "reduce() has no starting value in cart.ts, line 18.",
  },
  {
    t: "03:14:05",
    icon: "file",
    title: "Patched",
    body: "A one-line fix, checked against main before anything ships.",
  },
  {
    t: "03:14:30",
    icon: "github",
    brand: true,
    title: "PR opened",
    body: "PR #318 is ready for review on a hotfix/ branch.",
  },
];

/** Rail with ties, drawn in CSS. */
function Rail({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("h-3", className)}
      style={{
        background:
          "linear-gradient(#5a6680 0 0) 0 2px / 100% 2px no-repeat, linear-gradient(#5a6680 0 0) 0 8px / 100% 2px no-repeat, repeating-linear-gradient(90deg, #3a2a1c 0 6px, transparent 6px 22px)",
      }}
    />
  );
}

type Stop = (typeof STOPS)[number];

function Slot({ stop, last }: { stop: Stop; last: boolean }) {
  return (
    <div
      className={cn(
        "px-slot relative z-10 flex size-16 shrink-0 items-center justify-center",
        last && "ring-2 ring-[#3eeba3] ring-offset-2 ring-offset-[#0c1428]",
      )}
    >
      {stop.brand ? (
        <BrandLogo name={stop.icon as BrandName} className="size-7" />
      ) : (
        <PixelIcon name={stop.icon as IconName} className="size-8" />
      )}
    </div>
  );
}

function StopText({ stop }: { stop: Stop }) {
  return (
    <div>
      <div
        className={cn(
          "font-pixel text-[13px] tracking-wider",
          stop.hot ? "text-[#ff8a6e]" : "text-[#3eeba3]",
        )}
      >
        {stop.t}
      </div>
      <h3 className="mt-2 text-[16px] font-medium tracking-[-0.01em]">{stop.title}</h3>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-pretty text-muted-foreground">
        {stop.body}
      </p>
    </div>
  );
}

export function NightShift() {
  return (
    <section
      id="night-shift"
      className="night relative overflow-hidden pt-20 pb-28"
      style={{ background: "#0c1428" }}
    >
      <Container>
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-[560px]">
            <h2 className="text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
              Stop debugging at 3am. Start merging fixes.
            </h2>
          </div>
          <p className="max-w-[340px] text-[15px] leading-relaxed text-muted-foreground">
            Here&apos;s one checkout crash, from the first error to an open pull request. Every step
            is logged, so you can check Hotfix&apos;s work.
          </p>
        </div>

        {/* Mobile: a simple vertical list. */}
        <ol className="mt-14 grid gap-9 md:hidden">
          {STOPS.map((s, i) => (
            <li key={s.t} className="flex gap-4">
              <Slot stop={s} last={i === STOPS.length - 1} />
              <StopText stop={s} />
            </li>
          ))}
        </ol>

        {/* Desktop: slots spread edge to edge with rails between them; first stop
            hugs the left edge, last stop hugs the right edge. */}
        <ol
          className="mt-16 hidden md:grid"
          style={{
            gridTemplateColumns: "64px 1fr 64px 1fr 64px 1fr 64px 1fr 64px",
            rowGap: "24px",
          }}
        >
          {STOPS.map((s, i) => (
            <li key={s.t} className="contents">
              <div style={{ gridColumn: i * 2 + 1, gridRow: 1 }}>
                <Slot stop={s} last={i === STOPS.length - 1} />
              </div>
              {i < STOPS.length - 1 && (
                <div className="flex items-center" style={{ gridColumn: i * 2 + 2, gridRow: 1 }}>
                  <Rail className="w-full" />
                </div>
              )}
              <div
                className={cn(
                  "w-[176px]",
                  i === 0
                    ? "justify-self-start text-left"
                    : i === STOPS.length - 1
                      ? "justify-self-end text-right"
                      : "justify-self-center text-center",
                )}
                style={{ gridColumn: i * 2 + 1, gridRow: 2 }}
              >
                <StopText stop={s} />
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
