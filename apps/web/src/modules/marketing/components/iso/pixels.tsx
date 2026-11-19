import { cn } from "@/lib/utils";
import { rng } from "./iso";

const COLS = 168; // covers 2016px at 12px cells
const CELL = 12;

/**
 * Stair-stepped pixel border that dissolves one band into the next.
 * `color` is the colour of the band *below* the edge, which bleeds upward.
 */
export function PixelEdge({
  color,
  seed = 1,
  rows = 3,
  className,
  flip = false,
}: {
  color: string;
  seed?: number;
  rows?: number;
  className?: string;
  /** Bleed downward instead (edge sits at the bottom of the band above). */
  flip?: boolean;
}) {
  const r = rng(seed);
  const cells: { x: number; y: number }[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let row = 0; row < rows; row++) {
      // the lowest row is almost solid, upper rows get sparse
      const p = row === rows - 1 ? 0.92 : row === rows - 2 ? 0.42 : 0.14;
      if (r() < p) cells.push({ x: c, y: row });
    }
  }
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none relative h-9 w-full overflow-hidden", className)}
      style={{ height: rows * CELL }}
    >
      <svg
        aria-hidden
        width={COLS * CELL}
        height={rows * CELL}
        className={cn("absolute left-1/2 -translate-x-1/2", flip && "rotate-180")}
        shapeRendering="crispEdges"
      >
        {cells.map((c) => (
          <rect
            key={`${c.x}-${c.y}`}
            x={c.x * CELL}
            y={c.y * CELL}
            width={CELL}
            height={CELL}
            fill={color}
          />
        ))}
      </svg>
    </div>
  );
}

/** Scattered, slowly twinkling pixels for dark bands. */
export function PixelField({
  seed = 3,
  count = 26,
  className,
  tones = ["#ff5a47", "#ffb53a", "#33e29a", "#ff8a3d"],
  sizes = [8, 12],
}: {
  seed?: number;
  count?: number;
  className?: string;
  tones?: string[];
  sizes?: [number, number];
}) {
  const r = rng(seed);
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      {Array.from({ length: count }, (_, i) => {
        const size = r() < 0.7 ? sizes[0] : sizes[1];
        return (
          <span
            key={i}
            className="hf-twinkle absolute"
            style={{
              left: `${(r() * 100).toFixed(2)}%`,
              top: `${(r() * 100).toFixed(2)}%`,
              width: size,
              height: size,
              background: tones[Math.floor(r() * tones.length)],
              animationDelay: `${(r() * 6).toFixed(2)}s`,
              opacity: 0.35 + r() * 0.5,
            }}
          />
        );
      })}
    </div>
  );
}

/** A pixel flare rising from the bottom centre: errors burning off into green. */
export function PixelBurst({ className, seed = 11 }: { className?: string; seed?: number }) {
  const r = rng(seed);
  const W = 1200;
  const H = 420;
  const C = 10;
  const cells: { x: number; y: number; c: string; o: number }[] = [];
  const rays = 34;
  for (let k = 0; k < rays; k++) {
    const a = Math.PI + (k / (rays - 1)) * Math.PI; // upper half
    const len = 160 + r() * 280;
    for (let t = 30; t < len; t += C * (0.9 + r() * 0.6)) {
      const jitter = (r() - 0.5) * 18;
      const x = W / 2 + Math.cos(a) * t * 1.7 + jitter;
      const y = H + Math.sin(a) * t * 0.5;
      const f = t / len; // 0 near core → 1 at tip
      const c =
        f < 0.3
          ? "#c9fbe4"
          : f < 0.55
            ? "#3eeba3"
            : f < 0.8
              ? "#1fbf7c"
              : r() < 0.5
                ? "#ffb53a"
                : "#ff5a47";
      if (r() < 0.3 + (1 - f) * 0.6)
        cells.push({
          x: Math.round(x / C) * C,
          y: Math.round(y / C) * C,
          c,
          o: 0.35 + (1 - f) * 0.65,
        });
    }
  }
  // dense core
  for (let i = 0; i < 220; i++) {
    const a = Math.PI + r() * Math.PI;
    const t = r() ** 1.8 * 120;
    cells.push({
      x: Math.round((W / 2 + Math.cos(a) * t * 2.2) / C) * C,
      y: Math.round((H + Math.sin(a) * t * 0.6) / C) * C,
      c: r() < 0.5 ? "#c9fbe4" : "#3eeba3",
      o: 0.9,
    });
  }
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      className={cn("pointer-events-none", className)}
      shapeRendering="crispEdges"
    >
      {cells.map((c, i) => (
        <rect key={i} x={c.x} y={c.y} width={C} height={C} fill={c.c} opacity={c.o} />
      ))}
    </svg>
  );
}
