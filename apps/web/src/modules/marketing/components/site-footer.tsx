import { DOCS_URL, GITHUB_URL, INSTALL_CMD } from "../constants";
import { CopyCommand } from "./copy-command";
import { PixelBurst, PixelEdge, PixelField } from "./iso/pixels";
import { Wordmark } from "./site-header";
import { Container, Cta } from "./ui";

const LINKS = [
  { href: GITHUB_URL, label: "GitHub", external: true },
  { href: DOCS_URL, label: "Docs", external: true },
  { href: `${GITHUB_URL}/blob/main/LICENSE`, label: "MIT License", external: true },
  { href: "/login", label: "Sign in" },
];

/** Closing call to action and footer, on one dark band. */
export function SiteFooter() {
  return (
    <footer className="bg-white">
      <PixelEdge color="#09090a" seed={50} rows={4} />
      <div className="ink relative overflow-hidden">
        <PixelField seed={51} count={34} />
        <PixelBurst className="absolute bottom-14 left-1/2 w-[1400px] max-w-none -translate-x-1/2" />
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#09090a] to-transparent"
        />
        <Container className="relative flex flex-col items-center pt-24 pb-60 text-center sm:pt-28">
          <h2 className="font-pixel text-[34px] leading-[1.05] tracking-[-0.02em] text-balance sm:text-[54px]">
            Sleep through your
            <br /> next incident.
          </h2>
          <p className="mt-5 max-w-[420px] text-[15.5px] leading-relaxed text-muted-foreground">
            Free, open source and yours to run. Set it up once and let the next 3am page come with a
            fix attached.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-2.5">
            <Cta href="/signup" arrow>
              Start free
            </Cta>
            <CopyCommand command={INSTALL_CMD} />
          </div>
        </Container>
        <Container className="relative flex flex-col items-center justify-between gap-5 py-7 sm:flex-row">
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
