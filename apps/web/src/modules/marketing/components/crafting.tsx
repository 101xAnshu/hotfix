import { cn } from "@/lib/utils";
import { IncidentReplay } from "./incident-replay";
import { type IconName, PixelIcon } from "./pixel-icons";
import { Container, Eyebrow } from "./ui";

const INGREDIENTS: Record<string, { label: string; body: string }> = {
  logs: { label: "Error events", body: "Every occurrence, grouped by fingerprint." },
  trace: { label: "Stack trace", body: "Which line blew up, and how it got there." },
  file: { label: "Source files", body: "Only the files the trace points at." },
  commit: { label: "Recent commits", body: "What changed right before it broke." },
  chip: { label: "Your model", body: "Claude, GPT, OpenRouter or local Ollama." },
};

const GRID: (IconName | null)[] = [
  "logs",
  "trace",
  null,
  "commit",
  "chip",
  "file",
  null,
  "file",
  null,
];

function Slot({
  icon,
  size = "md",
  className,
  children,
}: {
  icon?: IconName | null;
  size?: "md" | "lg";
  className?: string;
  children?: React.ReactNode;
}) {
  const info = icon ? INGREDIENTS[icon] : undefined;
  return (
    <div
      className={cn(
        "px-slot group relative flex items-center justify-center",
        size === "lg" ? "size-[84px]" : "size-[60px]",
        className,
      )}
    >
      {icon && <PixelIcon name={icon} className={size === "lg" ? "size-12" : "size-9"} />}
      {info && (
        <span className="pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-20 hidden -translate-x-1/2 bg-[#0c0c0e] px-2 py-1 font-pixel text-[11px] whitespace-nowrap text-[#3eeba3] shadow-[0_0_0_2px_#2a1f4a] group-hover:block">
          {info.label}
        </span>
      )}
      {children}
    </div>
  );
}

/** A pixel arrow pointing right. */
function Arrow() {
  const rows = ["....w...", "....ww..", "wwwwwww.", "wwwwwwww", "wwwwwww.", "....ww..", "....w..."];
  return (
    <svg viewBox="0 0 8 7" shapeRendering="crispEdges" aria-hidden className="h-9 w-10">
      {rows.flatMap((r, y) =>
        [...r].map((c, x) =>
          c === "." ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill="#9c9c95" />
          ),
        ),
      )}
    </svg>
  );
}

export function Crafting() {
  return (
    <section id="how" className="bg-white py-28">
      <Container className="grid grid-cols-[minmax(0,1fr)] items-center gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="max-w-[460px]">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-4 text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
            Every fix has a recipe.
          </h2>
          <p className="mt-5 text-[15.5px] leading-relaxed text-pretty text-muted-foreground">
            Hotfix gathers the same evidence you would at 3am, hands it to your model, and only
            opens a pull request if the patch applies cleanly. If it doesn&apos;t, you get the
            diagnosis and manual steps instead.
          </p>
          <dl className="mt-9 grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {Object.entries(INGREDIENTS).map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <PixelIcon name={k as IconName} className="mt-0.5 size-6 shrink-0" />
                <div>
                  <dt className="text-[14px] font-medium">{v.label}</dt>
                  <dd className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                    {v.body}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex justify-center lg:justify-end">
          <div className="px-panel w-full max-w-[460px] p-5 sm:p-6">
            <div className="font-pixel text-[13px] tracking-wider text-[#55555d] uppercase">
              Hotfix · crafting
            </div>
            <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:justify-between">
              <div className="grid grid-cols-3 gap-1">
                {GRID.map((icon, i) => (
                  <Slot key={i} icon={icon} />
                ))}
              </div>
              <div className="rotate-90 sm:rotate-0">
                <Arrow />
              </div>
              <Slot icon="pr" size="lg" className="ring-2 ring-[#22d68c]">
                <span className="absolute right-1.5 bottom-0.5 font-pixel text-[16px] text-white [text-shadow:2px_2px_0_#3a3a3a]">
                  1
                </span>
              </Slot>
            </div>
            <div className="mt-5 flex items-center justify-between gap-3 bg-[#0c0c0e] px-3 py-2.5 font-mono text-[12px] text-[#a3a3ab]">
              <span className="truncate">
                <span className="text-[#3eeba3]">PR #318</span> · fix(cart): give reduce() a
                starting total
              </span>
              <span className="shrink-0 text-[#3eeba3]">+1 −1</span>
            </div>
          </div>
        </div>
      </Container>

      <Container className="mt-28">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <h3 className="text-[24px] font-medium tracking-[-0.03em]">Watch one get crafted.</h3>
          <p className="text-[14px] text-muted-foreground">
            An example run of the pipeline. Pick an incident.
          </p>
        </div>
        <div className="ink px-shadow">
          <IncidentReplay />
        </div>
      </Container>
    </section>
  );
}
