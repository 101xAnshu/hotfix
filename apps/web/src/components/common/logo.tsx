import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The Hotfix mark: a pixel "H" whose crossbar is a "+", drawn in three mint
 * shades with stepped corners. `d` = dark edge, `m` = leg, `p` = plus.
 */
export const MARK = [
  ".mm....mm.",
  "dmm....mmd",
  "dmm.pp.mmd",
  "dmm.pp.mmd",
  "dmmppppmmd",
  "dmmppppmmd",
  "dmm.pp.mmd",
  "dmm.pp.mmd",
  "dmm....mmd",
  ".mm....mm.",
] as const;

export const MARK_COLORS: Record<string, string> = {
  d: "#0f8f5c",
  m: "#33e29a",
  p: "#b4f7da",
};

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 10 10"
      className={cn("size-6", className)}
      aria-hidden
      shapeRendering="crispEdges"
    >
      {MARK.flatMap((row, y) =>
        [...row].map((c, x) =>
          c === "." ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={MARK_COLORS[c]} />
          ),
        ),
      )}
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2 text-[17px] font-medium tracking-tight", className)}
    >
      <LogoMark />
      <span>Hotfix</span>
    </Link>
  );
}
