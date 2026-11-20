/**
 * Tiny isometric voxel renderer. Every illustration on the landing page is
 * composed from boxes in world units and drawn as flat SVG polygons, so the
 * art stays crisp, themeable and weighs a few KB.
 *
 *   screen.x = (x - y) · cos30
 *   screen.y = (x + y) · sin30 - z
 *
 * Visible faces: top, the +y face ("left" on screen) and the +x face ("right").
 */

import { cn } from "@/lib/utils";

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;

export type Material = {
  top: string;
  left: string;
  right: string;
  /** Pixel colours that "drip" down the sides from the top edge. */
  drip?: string[];
  /** Pixel colours sprinkled over the top face. */
  speck?: string[];
  /** Pixel colours scattered over the side faces (texture). */
  grain?: string[];
};

export const M = {
  fix: {
    top: "#33e29a",
    left: "#122330",
    right: "#183041",
    drip: ["#33e29a", "#1fbf7c", "#a6f5d2", "#0f8f5c"],
    speck: ["#20c983", "#7cf0c0"],
    grain: ["#1d3a4d", "#0c1a24", "#1f8f63"],
  },
  bug: {
    top: "#ff5a47",
    left: "#2a1620",
    right: "#361b27",
    drip: ["#ff5a47", "#ff8a3d", "#ffc23d", "#c83a2e"],
    speck: ["#ff7a45", "#ffb03a"],
    grain: ["#47202d", "#1c0f16", "#b8402f"],
  },
  amber: {
    top: "#ffb53a",
    left: "#3a2412",
    right: "#4a2e16",
    drip: ["#ffb53a", "#ff8a3d", "#ffe08a"],
    speck: ["#ffcf6b"],
    grain: ["#53341a", "#2a190c", "#d98a2b"],
  },
  paper: {
    top: "#ffffff",
    left: "#ececea",
    right: "#e0e0dd",
    speck: ["#f6f6f4"],
  },
  ghost: { top: "#f3f3f1", left: "#e7e7e4", right: "#dcdcd9" },
  ink: {
    top: "#24242a",
    left: "#111114",
    right: "#18181c",
    speck: ["#2c2c33", "#1d1d22"],
  },
  slab: { top: "#1a1a1f", left: "#0d0d10", right: "#121216" },
  sky: {
    top: "#4aa3ff",
    left: "#122a4a",
    right: "#17345a",
    drip: ["#4aa3ff", "#8fd0ff", "#2b7bd6"],
    grain: ["#1d3d66", "#0c1d33"],
  },
  earth: {
    top: "#183041",
    left: "#122330",
    right: "#183041",
    grain: ["#1d3a4d", "#0c1a24", "#ff5a47", "#ffb53a", "#33e29a", "#8fd0ff"],
  },
  server: {
    top: "#2a2a31",
    left: "#141418",
    right: "#1b1b20",
    grain: ["#33e29a", "#ff5a47", "#26262c"],
  },
  leaf: {
    top: "#33e29a",
    left: "#0f8f5c",
    right: "#14a56b",
    speck: ["#7cf0c0", "#1fbf7c"],
    grain: ["#0b6e47", "#1fbf7c"],
  },
  trunk: { top: "#3a2a1c", left: "#24190f", right: "#2e2015" },
  glass: { top: "#2a2a31", left: "#17171b", right: "#1f1f24", speck: ["#33333b"] },
} satisfies Record<string, Material>;

export type Box = {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  m: Material;
  /** 0 to 1: how far the drip pixels reach down the sides. */
  drip?: number;
  /** 0 to 1: density of top-face specks. */
  speck?: number;
  /** 0 to 1: density of side-face texture pixels. Defaults to a light grain when the material has one. */
  grain?: number;
  /** Optional label printed flat on the top face, along the x axis. */
  label?: string;
  labelColor?: string;
  labelSize?: number;
  /**
   * Artwork printed flat on the top face. Coordinates are world units with the
   * origin at the face's (x, y) corner, so a w×d face spans 0..w × 0..d.
   */
  decal?: React.ReactNode;
  /**
   * Artwork printed upright on the +x ("right") face, readable left to right.
   * Origin is the face's top-left corner on screen; u runs 0..d, v runs downward 0..h.
   */
  front?: React.ReactNode;
  /** Explicit painter's order (lower draws first). Overrides the depth sort. */
  order?: number;
  /** Seed for the deterministic pixel texture. */
  seed?: number;
  className?: string;
};

type Pt = readonly [number, number];

function project(x: number, y: number, z: number, s: number): Pt {
  return [(x - y) * COS * s, (x + y) * SIN * s - z * s];
}

const poly = (pts: Pt[]) => pts.map(([a, b]) => `${a.toFixed(2)},${b.toFixed(2)}`).join(" ");

/** Mulberry32: tiny seeded RNG so server and client draw the same pixels. */
export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const CELL = 0.25; // texture pixel size in world units

function BoxShape({ b, s }: { b: Box; s: number }) {
  const z = b.z ?? 0;
  const { x, y, w, d, h, m } = b;
  const P = (px: number, py: number, pz: number) => project(px, py, pz, s);
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  const left = [P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z)];
  const right = [P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z)];

  const rand = rng(b.seed ?? Math.round((x * 31 + y * 17 + z * 7 + w * 3) * 100));
  const pixels: { pts: Pt[]; c: string }[] = [];

  // Drips: pixels hanging from the top edge, denser near the edge.
  if (m.drip && b.drip) {
    const rows = Math.max(1, Math.round(h / CELL));
    const reach = Math.max(1, Math.round(rows * b.drip));
    const sides: Array<"left" | "right"> = ["left", "right"];
    for (const side of sides) {
      const cols = Math.round((side === "left" ? w : d) / CELL);
      for (let c = 0; c < cols; c++) {
        // each column drips a random length
        const len = Math.floor(rand() ** 2.4 * reach) + (rand() < 0.7 ? 1 : 0);
        for (let r = 0; r < len; r++) {
          if (rand() < 0.18 && r > 0) continue;
          const col = m.drip[Math.floor(rand() * m.drip.length)]!;
          const zt = z + h - r * CELL;
          const zb = zt - CELL;
          if (side === "left") {
            const a = x + c * CELL;
            pixels.push({
              pts: [
                P(a, y + d, zt),
                P(a + CELL, y + d, zt),
                P(a + CELL, y + d, zb),
                P(a, y + d, zb),
              ],
              c: col,
            });
          } else {
            const a = y + c * CELL;
            pixels.push({
              pts: [
                P(x + w, a, zt),
                P(x + w, a + CELL, zt),
                P(x + w, a + CELL, zb),
                P(x + w, a, zb),
              ],
              c: col,
            });
          }
        }
      }
    }
  }

  // Grain on the side faces, below the drips.
  const grain = b.grain ?? (m.grain ? 0.09 : 0);
  if (m.grain && grain > 0) {
    const rows = Math.max(1, Math.round(h / CELL));
    for (const side of ["left", "right"] as const) {
      const cols = Math.round((side === "left" ? w : d) / CELL);
      for (let c = 0; c < cols; c++)
        for (let r = 1; r < rows; r++) {
          if (rand() > grain) continue;
          const col = m.grain[Math.floor(rand() * m.grain.length)]!;
          const zt = z + h - r * CELL;
          const zb = zt - CELL;
          const a = (side === "left" ? x : y) + c * CELL;
          pixels.unshift({
            pts:
              side === "left"
                ? [P(a, y + d, zt), P(a + CELL, y + d, zt), P(a + CELL, y + d, zb), P(a, y + d, zb)]
                : [
                    P(x + w, a, zt),
                    P(x + w, a + CELL, zt),
                    P(x + w, a + CELL, zb),
                    P(x + w, a, zb),
                  ],
            c: col,
          });
        }
    }
  }

  // Specks on the top face.
  if (m.speck && b.speck) {
    const cx = Math.round(w / CELL);
    const cy = Math.round(d / CELL);
    for (let i = 0; i < cx; i++)
      for (let j = 0; j < cy; j++) {
        if (rand() > b.speck) continue;
        const a = x + i * CELL;
        const c = y + j * CELL;
        pixels.push({
          pts: [
            P(a, c, z + h),
            P(a + CELL, c, z + h),
            P(a + CELL, c + CELL, z + h),
            P(a, c + CELL, z + h),
          ],
          c: m.speck[Math.floor(rand() * m.speck.length)]!,
        });
      }
  }

  let label: React.ReactNode = null;
  if (b.label) {
    const size = b.labelSize ?? 0.42;
    const [ox, oy] = P(x + 0.28, y + d / 2 + size * 0.36, z + h);
    label = (
      <text
        transform={`matrix(${COS} ${SIN} ${-COS} ${SIN} ${ox.toFixed(2)} ${oy.toFixed(2)})`}
        fontSize={size * s}
        fill={b.labelColor ?? "#0b0b0d"}
        className="font-pixel"
        style={{ letterSpacing: "0.02em" }}
      >
        {b.label}
      </text>
    );
  }

  return (
    <g className={b.className}>
      <polygon points={poly(left)} fill={m.left} />
      <polygon points={poly(right)} fill={m.right} />
      <polygon points={poly(top)} fill={m.top} />
      {pixels.map((p, i) => (
        <polygon key={i} points={poly(p.pts)} fill={p.c} />
      ))}
      {label}
      {b.front &&
        (() => {
          const [ox, oy] = P(x + w, y + d, z + h);
          return (
            <g
              transform={`matrix(${(COS * s).toFixed(4)} ${(-SIN * s).toFixed(4)} 0 ${s} ${ox.toFixed(2)} ${oy.toFixed(2)})`}
            >
              {b.front}
            </g>
          );
        })()}
      {b.decal &&
        (() => {
          const [ox, oy] = P(x, y, z + h);
          return (
            <g
              transform={`matrix(${(COS * s).toFixed(4)} ${(SIN * s).toFixed(4)} ${(-COS * s).toFixed(4)} ${(SIN * s).toFixed(4)} ${ox.toFixed(2)} ${oy.toFixed(2)})`}
            >
              {b.decal}
            </g>
          );
        })()}
    </g>
  );
}

/** Flat rectangle on the ground plane (z), e.g. rails, shadows, grid tiles. */
export function flat(x: number, y: number, w: number, d: number, z: number, s: number) {
  const P = (px: number, py: number) => project(px, py, z, s);
  return poly([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)]);
}

export function IsoScene({
  boxes,
  scale = 28,
  pad = 12,
  className,
  title,
  under,
  over,
}: {
  boxes: Box[];
  scale?: number;
  pad?: number;
  className?: string;
  title: string;
  /** Extra SVG drawn beneath the boxes (rails, ground). Receives the scale. */
  under?: (s: number) => React.ReactNode;
  over?: (s: number) => React.ReactNode;
}) {
  // Painter's order: far (small x+y, low z) first.
  const key = (b: Box) => b.order ?? b.x + b.y + (b.z ?? 0) * 0.5;
  const sorted = [...boxes].sort((a, b) => key(a) - key(b));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    const z = b.z ?? 0;
    for (const [px, py, pz] of [
      [b.x, b.y, z + b.h],
      [b.x + b.w, b.y, z + b.h],
      [b.x, b.y + b.d, z + b.h],
      [b.x + b.w, b.y + b.d, z],
      [b.x + b.w, b.y, z],
      [b.x, b.y + b.d, z],
    ] as const) {
      const [sx, sy] = project(px, py, pz, scale);
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
  }
  const vb = `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${(maxX - minX + pad * 2).toFixed(1)} ${(maxY - minY + pad * 2).toFixed(1)}`;
  return (
    <svg viewBox={vb} className={cn("h-auto w-full", className)} role="img" aria-label={title}>
      {under?.(scale)}
      {sorted.map((b, i) => (
        <BoxShape key={i} b={b} s={scale} />
      ))}
      {over?.(scale)}
    </svg>
  );
}

export { project };
