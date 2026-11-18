import { cn } from "@/lib/utils";

/**
 * One heartbeat complex (P wave, QRS spike, T wave) on a flat line.
 * x in [0, 1]; returns the deflection (positive = up).
 */
function ecg(x: number, center: number): number {
  const g = (mu: number, sigma: number, a: number) => a * Math.exp(-(((x - mu) / sigma) ** 2));
  return (
    g(center - 0.085, 0.018, 0.1) + // P
    g(center - 0.014, 0.006, -0.16) + // Q
    g(center, 0.007, 1) + // R
    g(center + 0.016, 0.007, -0.38) + // S
    g(center + 0.1, 0.03, 0.2) // T
  );
}

function tracePath(
  width: number,
  height: number,
  offset: number,
  amp: number,
  center: number,
): string {
  const mid = height * 0.58;
  const pts: string[] = [];
  for (let i = 0; i <= 600; i++) {
    const x = i / 600;
    // Lines fan out at the edges and pinch together through the spike.
    const pinch = 1 - 0.9 * Math.exp(-(((x - center) / 0.16) ** 2));
    const y = mid - ecg(x, center) * amp + offset * pinch;
    pts.push(`${(x * width).toFixed(1)},${y.toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
}

const W = 1400;
const H = 520;
const LINES = 15;
const CENTER = 0.47;
const TRACES = Array.from({ length: LINES }, (_, i) => {
  const k = i - (LINES - 1) / 2;
  return {
    d: tracePath(W, H, k * 13, 250 + 40 * Math.cos(i * 0.9), CENTER),
    opacity: 0.18 + 0.62 * (1 - Math.abs(k) / ((LINES - 1) / 2)),
    delay: Math.abs(k) * 0.06,
  };
});

/** Bundle of heartbeat traces: flat and red on the left, a spike, then calm mint. */
export function HeartbeatArt({ className }: { className?: string }) {
  const main = TRACES[(LINES - 1) / 2]!;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden
      className={cn("pointer-events-none", className)}
    >
      <defs>
        <linearGradient id="hb-stroke" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="0">
          <stop offset="0" style={{ stopColor: "var(--destructive)", stopOpacity: 0 }} />
          <stop offset="0.3" style={{ stopColor: "var(--destructive)", stopOpacity: 0.55 }} />
          <stop offset={CENTER - 0.03} style={{ stopColor: "var(--warning)" }} />
          <stop offset={CENTER + 0.06} style={{ stopColor: "var(--mint)" }} />
          <stop offset="1" style={{ stopColor: "var(--mint)", stopOpacity: 0.15 }} />
        </linearGradient>
        <linearGradient id="hb-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "white" }} />
          <stop offset="1" style={{ stopColor: "white", stopOpacity: 0.35 }} />
        </linearGradient>
        <mask id="hb-mask">
          <rect width={W} height={H} fill="url(#hb-fade)" />
        </mask>
      </defs>
      <g
        mask="url(#hb-mask)"
        fill="none"
        stroke="url(#hb-stroke)"
        strokeWidth="1.1"
        vectorEffect="non-scaling-stroke"
      >
        {TRACES.map((t, i) => (
          <path
            key={i}
            d={t.d}
            className="trace"
            style={{ opacity: t.opacity, animationDelay: `${t.delay}s`, ["--len" as string]: 2600 }}
          />
        ))}
        <path
          d={main.d}
          className="trace-pulse"
          strokeWidth="2.2"
          style={{ stroke: "var(--mint)", filter: "drop-shadow(0 0 6px var(--mint))" }}
        />
      </g>
    </svg>
  );
}

/** Dot-matrix heartbeat used at the bottom of the page. */
export function PixelPulse({ className }: { className?: string }) {
  const cols = 120;
  const rows = 18;
  const cells: { x: number; y: number; o: number }[] = [];
  for (let c = 0; c < cols; c++) {
    const x = c / (cols - 1);
    const beat = Math.max(ecg(x, 0.3), ecg(x, 0.72));
    const top = Math.round((1 - Math.min(1, Math.max(0, beat * 0.95 + 0.12))) * (rows - 1));
    for (let r = rows - 1; r >= top; r--) {
      const depth = (r - top) / Math.max(1, rows - 1 - top);
      // Deterministic sparkle so server and client render the same thing.
      const noise = ((c * 928371 + r * 12377) % 97) / 97;
      if (r === top || noise > 0.35 + depth * 0.5)
        cells.push({ x: c, y: r, o: r === top ? 1 : 0.15 + (1 - depth) * 0.35 });
    }
  }
  return (
    <svg
      viewBox={`0 0 ${cols * 10} ${rows * 10}`}
      aria-hidden
      className={cn("pointer-events-none w-full", className)}
    >
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x * 10 + 1}
          y={cell.y * 10 + 1}
          width="8"
          height="8"
          style={{ fill: "var(--mint)" }}
          opacity={cell.o}
        />
      ))}
    </svg>
  );
}
