import { DOCS_URL, GITHUB_URL, INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { rng } from "./iso/iso";
import { Wordmark } from "./site-header";
import { Container, Cta } from "./ui";

const LINKS = [
  { href: GITHUB_URL, label: "GitHub", external: true },
  { href: DOCS_URL, label: "Docs", external: true },
  { href: `${GITHUB_URL}/blob/main/LICENSE`, label: "MIT License", external: true },
  { href: "/login", label: "Sign in" },
];

const C = 12;
const COLS = 168;
const ROWS = 14;

/** Cross-section of the ground: turf, earth, stone and the odd ore. */
function Ground() {
  const r = rng(77);
  const cells: { x: number; y: number; c: string }[] = [];
  const ores = ["#ff5a47", "#ffb53a", "#33e29a", "#8fd0ff"];
  for (let x = 0; x < COLS; x++) {
    // ragged surface: 0–1 cells of air above the turf
    const lift = r() < 0.35 ? 1 : 0;
    for (let y = lift; y < ROWS; y++) {
      let c: string;
      if (y < 2) c = r() < 0.18 ? "#7cf0c0" : "#33e29a";
      else if (y < 3) c = r() < 0.55 ? "#1fbf7c" : "#183041";
      else if (y < 7) c = r() < 0.12 ? "#1d3a4d" : r() < 0.08 ? "#0c1a24" : "#183041";
      else c = r() < 0.12 ? "#16212c" : r() < 0.1 ? "#0a141c" : "#101b25";
      cells.push({ x, y, c });
    }
  }
  // ore veins
  for (let i = 0; i < 26; i++) {
    const ox = Math.floor(r() * COLS);
    const oy = 5 + Math.floor(r() * (ROWS - 6));
    const c = ores[Math.floor(r() * ores.length)]!;
    for (let k = 0; k < 3; k++)
      cells.push({ x: ox + Math.floor(r() * 2), y: oy + Math.floor(r() * 2), c });
  }
  return (
    <div aria-hidden className="relative h-[168px] overflow-hidden">
      <svg
        aria-hidden
        width={COLS * C}
        height={ROWS * C}
        className="absolute left-1/2 -translate-x-1/2"
        shapeRendering="crispEdges"
      >
        {cells.map((c, i) => (
          <rect key={i} x={c.x * C} y={c.y * C} width={C} height={C} fill={c.c} />
        ))}
      </svg>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-white">
      <Container className="flex flex-col items-center pt-24 pb-20 text-center">
        <h2 className="font-pixel text-[34px] leading-[1.05] tracking-[-0.02em] text-balance sm:text-[56px]">
          One command to set up.
          <br />
          <span className="text-[#0a8a56]">No more 3am debugging.</span>
        </h2>
        <p className="mt-5 max-w-[440px] text-[15.5px] leading-relaxed text-muted-foreground">
          Free and open source. Paste the command, connect a repo, and the next crash arrives with
          its fix attached.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2.5">
          <Cta href="/signup" arrow>
            Start free
          </Cta>
          <CopyCommand command={INSTALL_CMD} />
        </div>
      </Container>
      <Ground />
      <div className="ink" style={{ background: "#101b25" }}>
        <Container className="flex flex-col items-center justify-between gap-5 pt-2 pb-10 sm:flex-row">
          <div className="flex items-center gap-4">
            <Wordmark />
            <span className="text-[12.5px] text-faint">© 2026 · MIT licensed</span>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            {LINKS.map((l) => (
              <a
                key={l.label}
                href={l.href}
                {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}
                className="text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
              >
                {l.label}
              </a>
            ))}
          </nav>
        </Container>
      </div>
    </footer>
  );
}
