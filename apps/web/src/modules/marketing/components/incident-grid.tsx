"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const CELL = 64;
const STAGES = [
  { label: "ERROR", tone: "red" },
  { label: "ANALYZING", tone: "amber" },
  { label: "ROOT CAUSE", tone: "amber" },
  { label: "PATCHING", tone: "mint" },
  { label: "PR OPEN", tone: "mint" },
  { label: "MERGED", tone: "mint" },
] as const;

interface Tile {
  key: number;
  x: number;
  y: number;
  id: string;
  stage: number;
}

let seq = 0;
function randomTile(cols: number, rows: number): Tile {
  return {
    key: seq++,
    x: Math.floor(Math.random() * cols),
    y: Math.floor(Math.random() * rows),
    id: `HF-${Math.floor(Math.random() * 900 + 100)}`,
    stage: 0,
  };
}

/**
 * Background of the hero: incidents pop up as red cells and walk through the
 * pipeline (analyzing → PR → merged) before fading out.
 */
export function IncidentGrid({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ cols: 0, rows: 0 });
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      setDims({ cols: Math.ceil(el.clientWidth / CELL), rows: Math.ceil(el.clientHeight / CELL) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!dims.cols || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTiles(
        Array.from({ length: 18 }, () => ({ ...randomTile(dims.cols, dims.rows), stage: 4 })),
      );
      return;
    }
    const tick = setInterval(() => {
      setTiles((prev) => {
        const next = prev
          .map((t) => (Math.random() < 0.45 ? { ...t, stage: t.stage + 1 } : t))
          .filter((t) => t.stage < STAGES.length + 2);
        const target = Math.max(10, Math.floor((dims.cols * dims.rows) / 14));
        while (next.length < target) next.push(randomTile(dims.cols, dims.rows));
        return next;
      });
    }, 700);
    return () => clearInterval(tick);
  }, [dims, paused]);

  return (
    <div
      ref={ref}
      className={cn("absolute inset-0 overflow-hidden bg-grid", className)}
      aria-hidden
    >
      {tiles.map((t) => {
        const stage = STAGES[Math.min(t.stage, STAGES.length - 1)]!;
        const fading = t.stage >= STAGES.length;
        return (
          <div
            key={t.key}
            className={cn(
              "absolute flex flex-col justify-between border p-1.5 font-mono text-[7.5px] leading-none tracking-wide transition-all duration-700",
              stage.tone === "red" &&
                "border-destructive/60 bg-destructive/[0.12] text-destructive",
              stage.tone === "amber" && "border-warning/50 bg-warning/[0.08] text-warning",
              stage.tone === "mint" &&
                "border-mint/60 bg-mint/[0.10] text-mint shadow-[inset_0_0_18px_-6px_var(--mint)]",
              fading ? "opacity-0" : "opacity-100",
            )}
            style={{ left: t.x * CELL, top: t.y * CELL, width: CELL + 1, height: CELL + 1 }}
          >
            <span>{t.id}</span>
            <span>{stage.label}</span>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        className="pointer-events-auto absolute right-4 bottom-4 z-10 border border-border-strong bg-background px-3 py-1.5 font-mono text-[11px] uppercase text-muted-foreground hover:text-foreground"
        aria-hidden={false}
        aria-label={paused ? "Resume animation" : "Pause animation"}
      >
        {paused ? "▶ Play" : "❚❚ Pause"}
      </button>
    </div>
  );
}
