import Link from "next/link";
import { cn } from "@/lib/utils";

/** Pixel "+" mark — a bandage for prod. */
export function LogoMark({ className }: { className?: string }) {
  const cells = [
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
  ];
  return (
    <svg
      viewBox="0 0 6 6"
      className={cn("size-6 text-mint", className)}
      aria-hidden
      shapeRendering="crispEdges"
    >
      {cells.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="1"
          height="1"
          fill="currentColor"
          opacity={(x + y) % 3 === 0 ? 0.7 : 1}
        />
      ))}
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
