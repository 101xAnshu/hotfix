"use client";

import { ListIcon, XIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/common/logo";
import { HOSTED } from "@/lib/hosted";
import { cn } from "@/lib/utils";
import { DOCS_URL, GITHUB_URL } from "@/modules/marketing/constants";
import { BUTTON, Container } from "./ui";

// Hosted builds add Pricing; Detection makes room for it (the footer still links it).
const LINKS = [
  { href: "#how-it-works", label: "How it works" },
  ...(HOSTED ? [] : [{ href: "#detection", label: "Detection" }]),
  { href: "#proof", label: "Proof" },
  { href: "#integrations", label: "Integrations" },
  ...(HOSTED ? [{ href: "/pricing", label: "Pricing" }] : []),
  { href: "#faq", label: "FAQ" },
  { href: DOCS_URL, label: "Docs" },
];

/** Points at one card among its siblings for a moment, then lets them all settle back. */
function spotlight(card: HTMLElement) {
  const group = [
    ...(card.parentElement?.parentElement?.querySelectorAll<HTMLElement>("[data-spotlight]") ?? []),
  ];
  for (const c of group) c.dataset.spot = c === card ? "on" : "off";
  setTimeout(() => {
    for (const c of group) delete c.dataset.spot;
  }, 1400);
}

export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label="Hotfix home" className={cn("flex items-center gap-2", className)}>
      <LogoMark className="size-5" />
      <span className="text-[15px] font-medium tracking-[-0.02em]">Hotfix</span>
    </Link>
  );
}

/** `base` prefixes the in-page links, so the nav on another page (terms, privacy) leads home. */
export function Nav({ base = "" }: { base?: string }) {
  const to = (href: string) => (href.startsWith("#") ? base + href : href);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // In-page links (nav, footer) scroll smoothly to their section, clear of this sticky header,
  // without putting a #hash in the address bar. Reduced motion jumps instead.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const id = a?.getAttribute("href")?.slice(1);
      const el = id ? document.getElementById(id) : null;
      if (!el) return;
      e.preventDefault();
      // A link to one card (data-spotlight) brings its whole section into view, then points at
      // the card for a moment: its border lights, the others dim.
      const spot = el.hasAttribute("data-spotlight") ? el : null;
      // Side by side, the section fits the screen; stacked on a phone, go to the card itself.
      const dest = (spot && window.innerWidth >= 960 && spot.closest("section")) || el;
      // Sticky columns follow the reader's own scrolling, not a jump between sections: hold them
      // in place until this scroll ends.
      const held = [...document.querySelectorAll<HTMLElement>(".l-sticky")];
      for (const s of held) s.style.position = "static";
      let ended = false;
      const done = () => {
        if (ended) return;
        ended = true;
        for (const s of held) s.style.position = "";
        window.removeEventListener("scrollend", done);
        clearTimeout(timer);
        if (spot) spotlight(spot);
      };
      const timer = setTimeout(done, 1500);
      window.addEventListener("scrollend", done);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = dest.getBoundingClientRect().top + window.scrollY - 64;
      if (Math.abs(top - window.scrollY) < 2) return done();
      window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  const link =
    "text-[14px] whitespace-nowrap text-[var(--l-dim)] transition-colors duration-150 hover:text-[var(--l-text)]";

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b transition-[background-color,border-color] duration-200",
        scrolled || open
          ? "border-[var(--l-line)] bg-[#0a0a0a]/80 backdrop-blur-md"
          : "border-transparent bg-transparent",
      )}
    >
      <Container className="relative flex h-16 items-center gap-10">
        <Brand />
        <nav
          aria-label="Main"
          className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-7 min-[960px]:flex"
        >
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={to(l.href)}
              className={link}
              {...(l.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/login" className={cn(link, "hidden px-2 min-[960px]:block")}>
            Sign in
          </Link>
          <Link
            href="/login"
            data-cta="login:nav"
            className={cn(BUTTON.primary, "h-8 px-3 text-[13px]")}
          >
            Get started
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen(!open)}
            className="flex size-9 items-center justify-center rounded-lg text-[var(--l-dim)] hover:text-[var(--l-text)] min-[960px]:hidden"
          >
            {open ? <XIcon className="size-5" /> : <ListIcon className="size-5" />}
          </button>
        </div>
      </Container>
      {open && (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="animate-in fade-in-0 slide-in-from-top-1 l-rule duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] min-[960px]:hidden"
        >
          <Container className="flex flex-col py-2">
            {[
              ...LINKS,
              { href: GITHUB_URL, label: "GitHub" },
              { href: "/login", label: "Sign in" },
            ].map((l) => (
              <a
                key={l.label}
                href={to(l.href)}
                onClick={() => setOpen(false)}
                className="flex h-11 items-center text-[15px] text-[var(--l-dim)] hover:text-[var(--l-text)]"
              >
                {l.label}
              </a>
            ))}
          </Container>
        </nav>
      )}
    </header>
  );
}
