import { cn } from "@/lib/utils";
import { BrandLogo, type BrandName } from "./brand-logo";
import { type IconName, PixelIcon } from "./pixel-icons";
import { Container, Eyebrow } from "./ui";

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
    body: "A checkout error streams in from Vercel. Then 213 more.",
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
    t: "03:12:18",
    icon: "claude",
    brand: true,
    title: "Diagnosed",
    body: "reduce() has no initial value. cart.ts, line 18. 94% sure.",
  },
  {
    t: "03:12:22",
    icon: "file",
    title: "Patched",
    body: "A one-line fix, checked against main before it ships.",
  },
  {
    t: "03:12:26",
    icon: "github",
    brand: true,
    title: "PR opened",
    body: "PR #318 waits on a hotfix/ branch. Nobody got paged.",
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
            <Eyebrow>The night shift</Eyebrow>
            <h2 className="mt-4 text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
              Twenty-six seconds you&apos;ll sleep through.
            </h2>
          </div>
          <p className="max-w-[340px] text-[15px] leading-relaxed text-muted-foreground">
            One real incident, start to finish. Every step is logged, so you can read exactly what
            happened over coffee.
          </p>
        </div>

        <ol className="relative mt-16 grid gap-10 md:grid-cols-5 md:gap-4">
          {/* the track runs under the item slots on desktop */}
          <Rail className="absolute top-[26px] right-0 left-0 hidden md:block" />
          {STOPS.map((s, i) => (
            <li key={s.t} className="relative flex gap-4 md:flex-col md:gap-0">
              <div
                className={cn(
                  "px-slot relative z-10 flex size-16 shrink-0 items-center justify-center",
                  i === STOPS.length - 1 &&
                    "ring-2 ring-[#3eeba3] ring-offset-2 ring-offset-[#0c1428]",
                )}
              >
                {s.brand ? (
                  <BrandLogo name={s.icon as BrandName} className="size-7" />
                ) : (
                  <PixelIcon name={s.icon as IconName} className="size-8" />
                )}
              </div>
              <div className="md:mt-6">
                <div
                  className={cn(
                    "font-pixel text-[13px] tracking-wider",
                    s.hot ? "text-[#ff8a6e]" : "text-[#3eeba3]",
                  )}
                >
                  {s.t}
                </div>
                <h3 className="mt-2 text-[16px] font-medium tracking-[-0.01em]">{s.title}</h3>
                <p className="mt-1.5 max-w-[220px] text-[13.5px] leading-relaxed text-pretty text-muted-foreground">
                  {s.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
