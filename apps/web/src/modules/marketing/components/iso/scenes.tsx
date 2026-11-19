import { type Box, IsoScene, M, type Material, project, rng } from "./iso";

/* Pixel "+" from the logo, in a 6×6 grid. */
const PLUS = [
  [2, 0],
  [3, 0],
  [2, 1],
  [3, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 2],
  [4, 2],
  [5, 2],
  [0, 3],
  [1, 3],
  [2, 3],
  [3, 3],
  [4, 3],
  [5, 3],
  [2, 4],
  [3, 4],
  [2, 5],
  [3, 5],
] as const;

function plusMark(cx: number, cy: number, z: number, cell: number, m: Material, h = 0.3): Box[] {
  const o = (6 * cell) / 2;
  return PLUS.map(([i, j]) => ({
    x: cx - o + i * cell,
    y: cy - o + j * cell,
    z,
    w: cell,
    d: cell,
    h,
    m,
  }));
}

function tree(x: number, y: number, z: number, seed: number): Box[] {
  return [
    { x: x + 0.45, y: y + 0.45, z, w: 0.5, d: 0.5, h: 1.1, m: M.trunk },
    { x, y, z: z + 1.1, w: 1.4, d: 1.4, h: 1.1, m: M.leaf, speck: 0.2, grain: 0.15, seed },
    {
      x: x + 0.35,
      y: y + 0.35,
      z: z + 2.2,
      w: 0.7,
      d: 0.7,
      h: 0.5,
      m: M.leaf,
      speck: 0.2,
      seed: seed + 1,
    },
  ];
}

const TOP = 1.2; // island surface height

/**
 * Your production as a floating island at 3am: a Vercel ziggurat, Docker
 * containers, Postgres, one server on fire, and the Hotfix block sending a
 * pull request out on a minecart.
 */
export function IslandScene({ className }: { className?: string }) {
  const boxes: Box[] = [
    // underside: stepped earth, drawn first
    { x: 5, y: 3, z: -3.6, w: 4, d: 3, h: 1.2, m: M.earth, grain: 0.22, order: -103, seed: 3 },
    { x: 3, y: 1.8, z: -2.4, w: 8, d: 5.4, h: 1.2, m: M.earth, grain: 0.18, order: -102, seed: 2 },
    { x: 1, y: 0.8, z: -1.2, w: 12, d: 7.6, h: 1.2, m: M.earth, grain: 0.14, order: -101, seed: 1 },
    // the island surface
    {
      x: 0,
      y: 0,
      z: 0,
      w: 14,
      d: 9.4,
      h: TOP,
      m: M.fix,
      drip: 0.5,
      speck: 0.08,
      grain: 0.1,
      order: -100,
      seed: 7,
    },

    // Vercel ziggurat, back right
    { x: 10, y: 0.6, z: TOP, w: 3.2, d: 3.2, h: 0.7, m: M.ink, speck: 0.1, seed: 21 },
    { x: 10.45, y: 1.05, z: TOP + 0.7, w: 2.3, d: 2.3, h: 0.7, m: M.ink, seed: 22 },
    { x: 10.9, y: 1.5, z: TOP + 1.4, w: 1.4, d: 1.4, h: 0.7, m: M.ink, seed: 23 },
    { x: 11.3, y: 1.9, z: TOP + 2.1, w: 0.6, d: 0.6, h: 0.6, m: M.paper },

    // burning server, back left
    { x: 1.2, y: 0.9, z: TOP, w: 2.2, d: 2.2, h: 3.2, m: M.server, grain: 0.16, seed: 31 },
    {
      x: 1.2,
      y: 0.9,
      z: TOP + 3.2,
      w: 2.2,
      d: 2.2,
      h: 0.35,
      m: M.bug,
      drip: 1,
      speck: 0.3,
      seed: 32,
    },

    // floating error cubes near the fire
    {
      x: 0.4,
      y: 3.6,
      z: TOP + 2.6,
      w: 0.55,
      d: 0.55,
      h: 0.55,
      m: M.bug,
      drip: 0.6,
      seed: 41,
      className: "hf-bob",
    },
    {
      x: 3.9,
      y: -0.4,
      z: TOP + 3.6,
      w: 0.45,
      d: 0.45,
      h: 0.45,
      m: M.amber,
      seed: 42,
      className: "hf-bob hf-bob-1",
    },

    // the Hotfix block, centre
    {
      x: 5.2,
      y: 2.4,
      z: TOP,
      w: 3.2,
      d: 3.2,
      h: 2.4,
      m: M.fix,
      drip: 0.45,
      speck: 0.1,
      grain: 0.12,
      seed: 51,
    },
    ...plusMark(6.8, 4, TOP + 2.4, 0.4, M.paper, 0.25),

    // Docker containers, right front
    ...[0, 1, 2].map((i) => ({
      x: 9.3 + i * 1.25,
      y: 5.3,
      z: TOP,
      w: 1.1,
      d: 2,
      h: 0.9,
      m: M.sky,
      drip: 0.4,
      seed: 60 + i,
    })),
    { x: 9.9, y: 5.3, z: TOP + 0.9, w: 1.1, d: 2, h: 0.9, m: M.sky, drip: 0.4, seed: 64 },
    { x: 11.15, y: 5.3, z: TOP + 0.9, w: 1.1, d: 2, h: 0.9, m: M.sky, drip: 0.4, seed: 65 },

    // Postgres, left front: stacked discs
    ...[0, 1, 2].map((i) => ({
      x: 1.4,
      y: 5.6,
      z: TOP + i * 0.62,
      w: 1.9,
      d: 1.9,
      h: 0.5,
      m: i === 2 ? M.sky : { ...M.sky, top: "#2b7bd6" },
      seed: 70 + i,
    })),

    ...tree(4.0, 7.4, TOP, 81),
    ...tree(12.2, 3.6, TOP, 83),

    // rails from the Hotfix block to the island edge
    { x: 6.25, y: 5.6, z: TOP, w: 0.12, d: 3.8, h: 0.1, m: M.slab },
    { x: 7.25, y: 5.6, z: TOP, w: 0.12, d: 3.8, h: 0.1, m: M.slab },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({
      x: 6.0,
      y: 5.75 + i * 0.6,
      z: TOP,
      w: 1.6,
      d: 0.18,
      h: 0.06,
      m: M.trunk,
    })),
    // minecart carrying the PR
    {
      x: 6.15,
      y: 5.8,
      z: TOP + 0.1,
      w: 1.3,
      d: 1.1,
      h: 0.55,
      m: M.glass,
      speck: 0.2,
      seed: 91,
      className: "hf-cart",
      order: 20,
    },
    {
      x: 6.4,
      y: 6.0,
      z: TOP + 0.65,
      w: 0.8,
      d: 0.7,
      h: 0.6,
      m: M.fix,
      drip: 0.6,
      seed: 92,
      className: "hf-cart",
      order: 21,
    },
  ];

  return (
    <IsoScene
      title="Your production as a floating island: one server is on fire, and Hotfix sends a pull request out on a minecart"
      boxes={boxes}
      scale={30}
      pad={30}
      className={className}
      over={(s) => <Embers s={s} />}
    />
  );
}

/** Sparks rising off the burning server: red that cools to green. */
function Embers({ s }: { s: number }) {
  const r = rng(99);
  const [cx, cy] = project(2.3, 2, TOP + 3.6, s);
  return (
    <g>
      {Array.from({ length: 18 }, (_, i) => {
        const dx = (r() - 0.5) * s * 2.6;
        const dy = -r() * s * 2.2;
        const size = Math.round(s * (0.14 + r() * 0.14));
        return (
          <rect
            key={i}
            x={cx + dx}
            y={cy + dy}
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
