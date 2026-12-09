"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";

/** The home-page section another page's link asked for, read once the home page renders. */
let pending: string | null = null;

/** Height of the sticky header, so a section lands just below it. */
const HEADER = 64;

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

/** Scrolls a home-page section into view, clear of the sticky header. */
function goTo(el: HTMLElement, smooth: boolean) {
  // A link to one card (data-spotlight) brings its whole section into view, then points at the
  // card for a moment: its border lights, the others dim.
  const spot = el.hasAttribute("data-spotlight") ? el : null;
  // Side by side, the section fits the screen; stacked on a phone, go to the card itself.
  const dest = (spot && window.innerWidth >= 960 && spot.closest("section")) || el;
  const top = dest.getBoundingClientRect().top + window.scrollY - HEADER;
  if (!smooth) {
    window.scrollTo({ top, behavior: "instant" });
    if (spot) spotlight(spot);
    return;
  }
  // Sticky columns follow the reader's own scrolling, not a jump between sections: hold them in
  // place until this scroll ends.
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
  if (Math.abs(top - window.scrollY) < 2) return done();
  window.scrollTo({ top, behavior: smooth ? "smooth" : "instant" });
}

/**
 * Links to home-page sections ("#proof" on the home page, "/#proof" elsewhere) scroll to the
 * section without putting a #hash in the address bar. From another page, the home page opens
 * already at the section, without a reload or a flash of the hero first. Reduced motion jumps
 * instead of scrolling. Renders nothing.
 */
export function SectionLinks() {
  const router = useRouter();
  const pathname = usePathname();
  const home = pathname === "/";

  // Before the home page is painted: go to the section a link asked for, or the one in an
  // address someone typed or shared (usehotfix.com/#faq).
  useLayoutEffect(() => {
    if (!home) return;
    const id = pending ?? decodeURIComponent(window.location.hash.slice(1));
    pending = null;
    const el = id ? document.getElementById(id) : null;
    if (el) goTo(el, false);
  }, [home]);

  // The router writes the address once more as it starts, so the hash goes after that. A hash
  // typed into the address while already here gets the same treatment.
  useEffect(() => {
    if (!home) return;
    const clear = () =>
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
    const t = window.location.hash ? setTimeout(clear) : undefined;
    const onHash = () => {
      const el = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (el) goTo(el, false);
      clear();
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", onHash);
    };
  }, [home]);

  useEffect(() => {
    if (!home) router.prefetch("/");
  }, [home, router]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const href = (e.target as Element | null)?.closest?.("a")?.getAttribute("href") ?? "";
      const id = href.startsWith("/#")
        ? href.slice(2)
        : home && href.startsWith("#")
          ? href.slice(1)
          : "";
      if (!id) return;
      if (home) {
        const el = document.getElementById(id);
        if (!el) return;
        e.preventDefault();
        goTo(el, !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
        return;
      }
      e.preventDefault();
      pending = id;
      router.push("/", { scroll: false });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [home, router]);

  return null;
}
