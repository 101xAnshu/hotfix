import { MARK } from "@/components/common/logo";
import { DOCS_URL, GITHUB_URL } from "@/modules/marketing/constants";
import { Beams } from "./beams";
import { Container } from "./ui";

const COLS = [
  {
    title: "Product",
    links: [
      ["How it works", "#how-it-works"],
      ["Detection", "#detection"],
      ["Proof", "#proof"],
      ["Recovery", "#recovery"],
      ["FAQ", "#faq"],
    ],
  },
  {
    title: "Integrations",
    links: [
      ["Sources", "#sources"],
      ["Models", "#models"],
      ["Delivery", "#delivery"],
    ],
  },
  {
    title: "Resources",
    links: [
      ["Docs", DOCS_URL],
      ["Quickstart", `${GITHUB_URL}#quick-start`],
      ["Report an issue", `${GITHUB_URL}/issues`],
    ],
  },
  {
    title: "Project",
    links: [
      ["GitHub", GITHUB_URL],
      ["MIT license", `${GITHUB_URL}/blob/main/LICENSE`],
    ],
  },
];

/** The pixel H, pressed into the page like the wordmark beside it. */
function EmbossedMark() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      className="mb-[0.02em] size-[0.72em] shrink-0 [filter:drop-shadow(-1px_-1px_0_rgb(255_255_255/0.09))_drop-shadow(2px_2px_2px_rgb(0_0_0/0.65))_drop-shadow(0_2px_6px_rgb(0_0_0/0.6))]"
    >
      {MARK.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "." ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#1c1f1d" />
          ),
        ),
      )}
    </svg>
  );
}

export function Footer() {
  return (
    <footer className="relative overflow-hidden">
      <Container className="relative z-[1] grid grid-cols-2 gap-x-6 gap-y-10 pt-16 sm:grid-cols-4">
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="inline-block text-[14px] leading-5 text-[#b8b8b8]">
              {c.title}
              <span
                aria-hidden
                className="mt-2 block h-px w-6 bg-[linear-gradient(90deg,#3eeba3,transparent)]"
              />
            </p>
            <ul className="mt-5 flex flex-col gap-2">
              {c.links.map(([label, href]) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(href!.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                    className="text-[14px] leading-6 text-[#969696] transition-colors duration-150 hover:text-[var(--l-text)]"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Container>

      <div className="relative mt-24">
        <Container className="relative z-[1]">
          <span className="sr-only">Hotfix</span>
          {/* Mark plus wordmark fill the container exactly: the pair is 3.61em wide. */}
          <div aria-hidden className="relative [container-type:inline-size]">
            <div
              className="flex items-end gap-[0.1em] leading-[0.78] select-none"
              style={{ fontSize: "calc(100cqi / 3.61)" }}
            >
              <EmbossedMark />
              <p className="l-emboss font-bold tracking-[-0.04em]" data-text="Hotfix">
                <span>Hotfix</span>
              </p>
            </div>
          </div>
        </Container>
        <Container className="mono relative z-[1] mt-14 flex items-center justify-between text-[13px] text-[#8a8a8f]">
          <span>© 2026 Hotfix · MIT licensed</span>
        </Container>
        {/* Dawn: the hero's light again, rising off the bottom of the page. One still frame. */}
        <div
          className="relative z-0 -mt-4 h-[200px]"
          style={{ background: "linear-gradient(#0a0a0a, #0e4430 70%, #147350)" }}
        >
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent,rgb(62_235_163/0.12))]"
          />
          <Beams variant="dawn" still />
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[120px] bg-[linear-gradient(#0a0a0a,transparent)]"
          />
        </div>
      </div>
    </footer>
  );
}
