import { DOCS_URL, GITHUB_URL, INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { rng } from "./iso/iso";
import { Wordmark } from "./site-header";
import { Container, Cta } from "./ui";

const COLUMNS: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
  {
    title: "Product",
    links: [
      { href: "#night-shift", label: "How it works" },
      { href: "#integrations", label: "Integrations" },
      { href: "#features", label: "Features" },
      { href: "#faq", label: "FAQ" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: DOCS_URL, label: "Docs", external: true },
      { href: GITHUB_URL, label: "GitHub", external: true },
      { href: `${GITHUB_URL}/issues`, label: "Report an issue", external: true },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Start free" },
      { href: "/login", label: "Sign in" },
      { href: `${GITHUB_URL}/blob/main/LICENSE`, label: "MIT License", external: true },
    ],
  },
];

const C = 12;
const COLS = 168;
const ROWS = 14;

/** Cross-section of the ground: turf, earth, stone and the odd ore. */
export function Ground() {
  const r = rng(77);
  const cells: { x: number; y: number; c: string }[] = [];
  const ores = ["#ff5a47", "#ffb53a", "#33e29a", "#8fd0ff"];
  for (let x = 0; x < COLS; x++) {
    // ragged surface: zero or one cell of air above the turf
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
          Ready to stop
          <br />
          <span className="text-[#0a8a56]">debugging at 3am?</span>
        </h2>
        <p className="mt-5 max-w-[440px] text-[15.5px] leading-relaxed text-muted-foreground">
          Free and open source. One command to install.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2.5">
          <Cta href="/login" arrow>
            Start free
          </Cta>
          <CopyCommand command={INSTALL_CMD} />
        </div>
      </Container>
      <Ground />
      <div className="ink" style={{ background: "#101b25" }}>
        <Container className="grid gap-10 pt-4 pb-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-[260px] text-[13px] leading-relaxed text-muted-foreground">
              Production errors, turned into fix PRs. Open source and self-hostable.
            </p>
            <p className="mt-6 text-[12px] text-faint">© 2026 Hotfix · MIT licensed</p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <div className="font-pixel text-[11px] tracking-wider text-faint uppercase">
                {col.title}
              </div>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <a
                      href={l.href}
                      {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}
                      className="text-[13.5px] text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </Container>
      </div>
    </footer>
  );
}
