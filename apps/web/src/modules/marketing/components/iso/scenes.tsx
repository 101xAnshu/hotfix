import { type Box, flat, IsoScene, M, type Material, project, rng } from "./iso";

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

/** File-like slab with code bars printed on top. `hot` marks the faulty line. */
function file(
  x: number,
  y: number,
  z: number,
  opts: { w?: number; d?: number; hot?: Material; hotRow?: number } = {},
): Box[] {
  const w = opts.w ?? 2.2;
  const d = opts.d ?? 2.6;
  const boxes: Box[] = [{ x, y, z, w, d, h: 0.32, m: M.paper }];
  const widths = [1.3, 0.9, 1.5, 1.1, 0.7];
  widths.forEach((bw, r) => {
    if (r * 0.48 + 0.5 > d - 0.2) return;
    const hot = opts.hot && r === (opts.hotRow ?? 2);
    boxes.push({
      x: x + 0.3,
      y: y + 0.32 + r * 0.46,
      z: z + 0.32,
      w: hot ? w - 0.6 : bw,
      d: 0.2,
      h: hot ? 0.14 : 0.05,
      m: hot ? opts.hot! : { top: "#d9d9d6", left: "#cfcfcc", right: "#c6c6c3" },
      drip: hot ? 0.9 : 0,
    });
  });
  return boxes;
}

/* ── Hero ─────────────────────────────────────────────────────────────── */

/** Errors roll in on a rail, hit the Hotfix block, and leave as a pull request. */
export function HeroScene({ className }: { className?: string }) {
  const errors: Box[] = [-6.2, -4.1, -2.2].map((x, i) => ({
    x,
    y: 5.45,
    w: 1.1,
    d: 1.1,
    h: 1.1,
    m: i === 1 ? M.amber : M.bug,
    drip: 0.8,
    speck: 0.25,
    seed: 40 + i,
    className: `hf-bob hf-bob-${i}`,
  }));
  const boxes: Box[] = [
    // the Hotfix block
    { x: 2, y: 3.5, w: 5, d: 5, h: 3.2, m: M.fix, drip: 0.45, speck: 0.12, grain: 0.12, seed: 7 },
    ...plusMark(4.5, 6, 3.2, 0.55, M.paper, 0.32),
    ...errors,
    // the PR slab
    {
      x: 8.6,
      y: 5.05,
      w: 5.6,
      d: 1.9,
      h: 0.7,
      m: M.fix,
      drip: 0.9,
      speck: 0.05,
      label: "PR #318",
      labelColor: "#0b2a1c",
      labelSize: 0.7,
      seed: 11,
    },
    // a merged checkmark tile at the end of the line
    { x: 15.2, y: 5.25, w: 1.5, d: 1.5, h: 1.5, m: M.glass, speck: 0.4, seed: 5 },
    { x: 15.55, y: 5.6, z: 1.5, w: 0.8, d: 0.8, h: 0.3, m: M.fix },
  ];
  return (
    <IsoScene
      title="Errors flow into Hotfix and come out as a pull request"
      boxes={boxes}
      scale={30}
      pad={40}
      className={className}
      under={(s) => (
        <g>
          {Array.from({ length: 13 }, (_, i) =>
            Array.from({ length: 6 }, (_, j) =>
              (i + j) % 2 === 0 ? (
                <polygon
                  key={`${i}-${j}`}
                  points={flat(-8 + i * 2, 1.5 + j * 2, 2, 2, 0, s)}
                  fill="rgb(255 255 255 / 0.018)"
                />
              ) : null,
            ),
          )}
          <polygon points={flat(-7.5, 5, 9.5, 2, 0, s)} fill="rgb(255 255 255 / 0.04)" />
          <polygon points={flat(7, 4.75, 10.5, 2.5, 0, s)} fill="rgb(62 235 163 / 0.07)" />
          {/* dashed rail markers */}
          {Array.from({ length: 9 }, (_, i) => (
            <polygon
              key={i}
              points={flat(-7 + i * 1.05, 5.95, 0.5, 0.1, 0, s)}
              fill="rgb(255 255 255 / 0.12)"
            />
          ))}
          <polygon points={flat(1.6, 3.1, 5.8, 5.8, 0, s)} fill="rgb(62 235 163 / 0.06)" />
        </g>
      )}
      over={(s) => <Embers s={s} />}
    />
  );
}

/** Rising pixels above the block: red sparks that cool to green. Pure CSS motion. */
function Embers({ s }: { s: number }) {
  const r = rng(99);
  const [cx, cy] = project(4.5, 6, 3.6, s);
  return (
    <g>
      {Array.from({ length: 22 }, (_, i) => {
        const dx = (r() - 0.5) * s * 7;
        const dy = -r() * s * 4.2 - s * 0.6;
        const size = Math.round(s * (0.16 + r() * 0.16));
        return (
          <rect
            key={i}
            x={cx + dx}
            y={cy + dy}
            width={size}
            height={size}
            className="hf-ember"
            style={
              {
                animationDelay: `${(r() * 4).toFixed(2)}s`,
                animationDuration: `${(3.2 + r() * 2.6).toFixed(2)}s`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </g>
  );
}

/* ── Four pillars: the base plate cools from red to green across the story ── */

function plate(m: Material, seed: number): Box {
  return { x: 0, y: 0, w: 4, d: 4, h: 1, m, drip: 0.6, speck: 0.14, seed };
}

export function CatchScene() {
  return (
    <IsoScene
      title="Logs stacked on a red base"
      scale={22}
      boxes={[
        plate(M.bug, 1),
        { x: 0.6, y: 0.7, z: 1, w: 2.8, d: 0.75, h: 0.3, m: M.paper },
        { x: 0.6, y: 1.65, z: 1, w: 2.8, d: 0.75, h: 0.3, m: M.paper },
        { x: 0.6, y: 2.6, z: 1, w: 2.8, d: 0.75, h: 0.3, m: M.paper },
        { x: 0.75, y: 0.75, z: 1.3, w: 2.2, d: 0.65, h: 0.42, m: M.bug, drip: 1, seed: 3 },
        { x: 2.1, y: 2.0, z: 2.2, w: 0.55, d: 0.55, h: 0.55, m: M.amber, drip: 0.6 },
      ]}
    />
  );
}

export function DiagnoseScene() {
  return (
    <IsoScene
      title="A source file with the faulty line highlighted"
      scale={22}
      boxes={[
        plate(M.amber, 2),
        ...file(0.6, 0.6, 1, { w: 2.8, d: 2.8, hot: M.bug, hotRow: 2 }),
        { x: 2.55, y: 0.5, z: 2.0, w: 0.7, d: 0.7, h: 0.7, m: M.amber, drip: 0.6, seed: 9 },
      ]}
    />
  );
}

export function PatchScene() {
  return (
    <IsoScene
      title="The same file with a green patched line"
      scale={22}
      boxes={[
        plate(M.fix, 3),
        ...file(0.6, 0.6, 1, { w: 2.8, d: 2.8, hot: M.fix, hotRow: 2 }),
        { x: 2.45, y: 0.55, z: 1.9, w: 0.8, d: 0.8, h: 0.8, m: M.fix, drip: 0.7, seed: 12 },
      ]}
    />
  );
}

export function MergeScene() {
  return (
    <IsoScene
      title="A phone with a green merge button"
      scale={22}
      boxes={[
        plate(M.fix, 4),
        { x: 0.9, y: 0.45, z: 1, w: 2.2, d: 3.1, h: 0.32, m: M.ink },
        { x: 1.1, y: 0.65, z: 1.32, w: 1.8, d: 2.7, h: 0.04, m: M.glass, speck: 0.25, seed: 6 },
        { x: 1.3, y: 0.95, z: 1.36, w: 1.4, d: 0.3, h: 0.06, m: M.paper },
        {
          x: 1.3,
          y: 1.4,
          z: 1.36,
          w: 1.0,
          d: 0.25,
          h: 0.06,
          m: { top: "#6b6b75", left: "#4a4a52", right: "#55555e" },
        },
        { x: 1.3, y: 2.55, z: 1.36, w: 1.4, d: 0.55, h: 0.22, m: M.fix, drip: 0.6, seed: 8 },
      ]}
    />
  );
}

/* ── Bento scenes ─────────────────────────────────────────────────────── */

const GROUND = (s: number, x: number, y: number, w: number, d: number) => (
  <polygon points={flat(x, y, w, d, 0, s)} fill="#ebebe8" />
);

export function SourcesScene() {
  const names = ["vercel", "sentry", "docker", "cli"];
  return (
    <IsoScene
      title="Four sources feeding errors into Hotfix"
      scale={20}
      pad={16}
      under={(s) => (
        <g>
          {GROUND(s, -0.6, -0.4, 1.0, 8.6)}
          {names.map((_, i) => (
            <polygon key={i} points={flat(-0.6, i * 2 + 0.6, 2.2, 0.35, 0, s)} fill="#ebebe8" />
          ))}
        </g>
      )}
      boxes={names.map((n, i) => ({
        x: 1.4 + (i % 2) * 0.6,
        y: i * 2,
        w: 6,
        d: 1.3,
        h: 0.6,
        m: i === 2 ? M.amber : M.bug,
        drip: 0.9,
        speck: 0.04,
        label: n,
        labelColor: "#2a1620",
        labelSize: 0.62,
        seed: 20 + i,
      }))}
    />
  );
}

export function GroupScene() {
  const r = rng(5);
  const bits: Box[] = Array.from({ length: 10 }, (_, i) => ({
    x: r() * 3.2,
    y: r() * 4.2,
    z: r() * 0.6,
    w: 0.5,
    d: 0.5,
    h: 0.5,
    m: i % 3 === 0 ? M.amber : M.bug,
    drip: 0.5,
    seed: 60 + i,
  }));
  return (
    <IsoScene
      title="Many error events grouped into one incident"
      scale={22}
      pad={16}
      under={(s) => GROUND(s, -0.4, -0.4, 10.2, 5.6)}
      boxes={[
        ...bits,
        {
          x: 5.4,
          y: 0.9,
          w: 3.6,
          d: 3,
          h: 1.4,
          m: M.bug,
          drip: 0.8,
          speck: 0.08,
          label: "HF-03K",
          labelColor: "#2a1620",
          labelSize: 0.62,
          seed: 77,
        },
      ]}
    />
  );
}

export function RootCauseScene() {
  return (
    <IsoScene
      title="A diagnosis with a confidence score"
      scale={22}
      pad={16}
      under={(s) => GROUND(s, -0.4, -0.4, 7.4, 4.4)}
      boxes={[
        ...file(0, 0, 0, { w: 3.2, d: 3.6, hot: M.bug, hotRow: 3 }),
        {
          x: 4,
          y: 0.6,
          w: 2.6,
          d: 2.4,
          h: 1.2,
          m: M.fix,
          drip: 0.8,
          speck: 0.06,
          label: "94%",
          labelColor: "#0b2a1c",
          labelSize: 0.9,
          seed: 31,
        },
      ]}
    />
  );
}

export function ModelsScene() {
  const names = ["claude", "gpt", "ollama"];
  return (
    <IsoScene
      title="Interchangeable model layers"
      scale={22}
      pad={16}
      under={(s) => GROUND(s, -0.6, -0.6, 4.6, 4.2)}
      boxes={names.map((n, i) => ({
        x: 0,
        y: 0,
        z: i * 1.15,
        w: 3.4,
        d: 3,
        h: 0.85,
        m: i === 2 ? M.fix : i === 1 ? M.ink : M.amber,
        drip: 0.9,
        speck: 0.05,
        label: n,
        labelColor: i === 1 ? "#e9e9ee" : i === 2 ? "#0b2a1c" : "#3a2412",
        labelSize: 0.6,
        seed: 40 + i,
      }))}
    />
  );
}

export function PhoneScene() {
  return (
    <IsoScene
      title="Merge from your phone"
      scale={22}
      pad={16}
      under={(s) => GROUND(s, -0.6, -0.6, 4.4, 5.6)}
      boxes={[
        { x: 0, y: 0, w: 3.2, d: 4.4, h: 0.4, m: M.ink },
        { x: 0.25, y: 0.25, z: 0.4, w: 2.7, d: 3.9, h: 0.04, m: M.glass, speck: 0.18, seed: 4 },
        { x: 0.5, y: 0.6, z: 0.44, w: 2.1, d: 0.35, h: 0.06, m: M.paper },
        {
          x: 0.5,
          y: 1.15,
          z: 0.44,
          w: 1.5,
          d: 0.3,
          h: 0.06,
          m: { top: "#6b6b75", left: "#4a4a52", right: "#55555e" },
        },
        {
          x: 0.5,
          y: 1.65,
          z: 0.44,
          w: 1.8,
          d: 0.3,
          h: 0.06,
          m: { top: "#6b6b75", left: "#4a4a52", right: "#55555e" },
        },
        {
          x: 0.5,
          y: 3.0,
          z: 0.44,
          w: 2.1,
          d: 0.85,
          h: 0.32,
          m: M.fix,
          drip: 0.7,
          label: "merge",
          labelColor: "#0b2a1c",
          labelSize: 0.5,
          seed: 2,
        },
      ]}
    />
  );
}

export function SelfHostScene() {
  const towers = [
    { n: "api", h: 2.4 },
    { n: "worker", h: 1.8 },
    { n: "pg", h: 1.2 },
  ];
  return (
    <IsoScene
      title="Your own server running api, worker and postgres"
      scale={22}
      pad={16}
      under={(s) => GROUND(s, -0.6, -0.6, 8.6, 3.4)}
      boxes={[
        ...towers.map((t, i) => ({
          x: i * 2.7,
          y: 0,
          w: 2.1,
          d: 2.1,
          h: t.h,
          m: M.paper,
          speck: 0.1,
          label: t.n,
          labelColor: "#9a9aa0",
          labelSize: 0.5,
          seed: 50 + i,
        })),
        { x: 0.55, y: 0.55, z: 2.4, w: 1, d: 1, h: 1, m: M.fix, drip: 0.8, seed: 9 },
      ]}
    />
  );
}
