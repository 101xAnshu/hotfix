import { MARK, MARK_COLORS } from "@/components/common/logo";
import { type BrandName, brandFragment } from "../brand-logo";
import { type Box, IsoScene, M, type Material, project, rng } from "./iso";

/** The Hotfix mark as a flat SVG fragment, for printing upright on a face. */
function markFragment(x: number, y: number, size: number) {
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      aria-hidden
    >
      {MARK.flatMap((row, j) =>
        [...row].map((c, i) =>
          c === "." ? null : (
            <rect key={`${i}-${j}`} x={i} y={j} width="1.02" height="1.02" fill={MARK_COLORS[c]} />
          ),
        ),
      )}
    </svg>
  );
}

/** A service block: a white right face carrying the official logo, brand-coloured top and side. */
function service(
  name: BrandName,
  x: number,
  y: number,
  size: number,
  h: number,
  brand: [top: string, side: string],
  seed: number,
): Box {
  const logo = Math.min(size, h) * 0.66;
  return {
    x,
    y,
    z: TOP,
    w: size,
    d: size,
    h,
    m: { top: brand[0], left: brand[1], right: "#f4f4f1", speck: [brand[1]] },
    speck: 0.06,
    seed,
    front: brandFragment(name, (size - logo) / 2, (h - logo) / 2, logo),
  };
}

/** A pair of rails with ties, running along +x. */
function railX(x0: number, x1: number, yc: number): Box[] {
  const out: Box[] = [
    { x: x0, y: yc - 0.42, z: TOP, w: x1 - x0, d: 0.1, h: 0.08, m: M.slab, order: -50 },
    { x: x0, y: yc + 0.32, z: TOP, w: x1 - x0, d: 0.1, h: 0.08, m: M.slab, order: -50 },
  ];
  for (let t = x0 + 0.15; t < x1 - 0.1; t += 0.55)
    out.push({ x: t, y: yc - 0.6, z: TOP, w: 0.2, d: 1.2, h: 0.05, m: M.trunk, order: -51 });
  return out;
}

/** A cart riding a rail. `tone` is the cargo. */
function cart(x: number, yc: number, cargo: Material, delay: string, seed: number): Box[] {
  return [
    {
      x,
      y: yc - 0.45,
      z: TOP + 0.08,
      w: 0.9,
      d: 0.9,
      h: 0.4,
      m: M.glass,
      seed,
      className: `hf-cart ${delay}`,
      order: -10,
    },
    {
      x: x + 0.15,
      y: yc - 0.3,
      z: TOP + 0.48,
      w: 0.6,
      d: 0.6,
      h: 0.6,
      m: cargo,
      drip: 0.6,
      seed: seed + 1,
      className: `hf-cart ${delay}`,
      order: -9,
    },
  ];
}

const TOP = 1; // ground height

const ROWS = [2.2, 4.6, 7.0] as const; // input lanes (y centres)

/**
 * What Hotfix does, as a little voxel factory: your services (Vercel, Sentry,
 * Docker) send error carts down the rails into Hotfix; a fix leaves as a pull
 * request to GitHub and a ping to Telegram.
 */
export function IslandScene({ className }: { className?: string }) {
  const boxes: Box[] = [
    // floating ground with a stepped underside
    { x: 3, y: 2, z: -2.2, w: 9, d: 5, h: 1.1, m: M.earth, grain: 0.22, order: -103, seed: 3 },
    { x: 1, y: 1, z: -1.1, w: 14, d: 7.2, h: 1.1, m: M.earth, grain: 0.16, order: -102, seed: 2 },
    {
      x: -0.8,
      y: 0.4,
      z: 0,
      w: 20.6,
      d: 8.8,
      h: TOP,
      m: M.fix,
      drip: 0.45,
      speck: 0.07,
      grain: 0.1,
      order: -100,
      seed: 7,
    },

    // inputs: your services
    service("vercel", 0, ROWS[0] - 1, 2, 1.7, ["#2a2a30", "#111114"], 11),
    service("sentry", 0, ROWS[1] - 1, 2, 1.7, ["#5b4a9a", "#362d59"], 12),
    service("docker", 0, ROWS[2] - 1, 2, 1.7, ["#4aa3ff", "#1d63b8"], 13),

    ...ROWS.flatMap((y) => railX(2, 6.2, y)),
    ...cart(2.2, ROWS[0], M.bug, "hf-delay-0", 21),
    ...cart(2.2, ROWS[1], M.amber, "hf-delay-1", 23),
    ...cart(2.2, ROWS[2], M.bug, "hf-delay-2", 25),

    // Hotfix
    {
      x: 6.2,
      y: 1.4,
      w: 3.6,
      d: 6.4,
      z: TOP,
      h: 2.4,
      // clean dark sides so the logo reads; the status lights sit on top
      m: {
        top: "#26262c",
        left: "#121215",
        right: "#18181c",
        speck: ["#33e29a", "#33e29a", "#33e29a", "#ff5a47", "#34343c", "#34343c"],
      },
      speck: 0.05,
      grain: 0,
      seed: 31,
      // the logo, upright on the face that points at the outputs
      front: markFragment((6.4 - 2.1) / 2, (2.4 - 2.1) / 2, 2.1),
    },

    // output, in order: Hotfix pings you on Telegram, you tap Merge, GitHub merges
    ...railX(9.8, 12.2, ROWS[1]),
    ...cart(9.9, ROWS[1], M.fix, "hf-cart-short hf-delay-1", 41),
    service("telegram", 12.2, ROWS[1] - 0.8, 1.6, 1.2, ["#4aa3ff", "#1d63b8"], 52),
    ...railX(13.8, 16.2, ROWS[1]),
    ...cart(13.9, ROWS[1], M.fix, "hf-cart-short hf-delay-2", 43),
    service("github", 16.2, ROWS[1] - 1.1, 2.2, 1.9, ["#2a2a30", "#111114"], 51),
  ];

  return (
    <IsoScene
      title="Errors from Vercel, Sentry and Docker ride into Hotfix, the fix goes to you on Telegram, you tap Merge, and it lands on GitHub"
      boxes={boxes}
      scale={26}
      pad={34}
      className={className}
      over={(s) => <Tags s={s} />}
    />
  );
}

/** Small pixel tags pinned above the scene so the flow reads at a glance. */
function Tags({ s }: { s: number }) {
  const tag = (
    x: number,
    y: number,
    z: number,
    text: string,
    bg: string,
    fg: string,
    key: string,
  ) => {
    const [sx, sy] = project(x, y, z, s);
    const w = text.length * 7.4 + 14;
    return (
      <g key={key} transform={`translate(${(sx - w / 2).toFixed(1)} ${(sy - 22).toFixed(1)})`}>
        <rect width={w} height="19" fill={bg} />
        <rect x={w / 2 - 3} y="19" width="6" height="5" fill={bg} />
        <text
          x={w / 2}
          y="13.5"
          textAnchor="middle"
          fontSize="11"
          fill={fg}
          className="font-pixel"
          style={{ letterSpacing: "0.04em" }}
        >
          {text}
        </text>
      </g>
    );
  };
  return (
    <g>
      {tag(1, 0.2, TOP + 1.7, "ERRORS IN", "#ff5a47", "#2a1620", "a")}
      {tag(8, 2.6, TOP + 3.4, "HOTFIX FIXES IT", "#3eeba3", "#03140c", "b")}
      {tag(13, 3.8, TOP + 1.2, "YOU TAP MERGE", "#4aa3ff", "#04122a", "c")}
      {tag(17.3, 3.5, TOP + 1.9, "MERGED", "#ffffff", "#0c0c0e", "d")}
    </g>
  );
}

/** Rising sparks: red that cools to green. Kept for other scenes. */
export function Embers({ s, at }: { s: number; at: [number, number, number] }) {
  const r = rng(99);
  const [cx, cy] = project(at[0], at[1], at[2], s);
  return (
    <g>
      {Array.from({ length: 14 }, (_, i) => {
        const size = Math.round(s * (0.14 + r() * 0.14));
        return (
          <rect
            key={i}
            x={cx + (r() - 0.5) * s * 2.6}
            y={cy - r() * s * 2.2}
            width={size}
            height={size}
            className="hf-ember"
            style={{
              animationDelay: `${(r() * 4).toFixed(2)}s`,
              animationDuration: `${(3 + r() * 2.4).toFixed(2)}s`,
            }}
          />
        );
      })}
    </g>
  );
}
