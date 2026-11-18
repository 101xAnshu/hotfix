import { MODELS, NOTIFY, SOURCES } from "../constants";

/** Terminal-style status line: what Hotfix plugs into, at a glance. */
export function StatusStrip() {
  const groups = [
    { key: "ingest", items: SOURCES },
    { key: "models", items: MODELS },
    { key: "notify", items: NOTIFY },
  ];
  return (
    <div className="scrollbar-thin flex items-stretch overflow-x-auto border-y border-border bg-surface font-mono text-[12px]">
      <div className="flex shrink-0 items-center gap-2 border-r border-border px-5 py-3 text-mint">
        <span className="size-1.5 rounded-full bg-mint shadow-[0_0_6px_var(--mint)]" />
        on call
      </div>
      {groups.map((g) => (
        <div
          key={g.key}
          className="flex shrink-0 items-center gap-3 border-r border-border px-5 py-3"
        >
          <span className="text-faint">{g.key}</span>
          <span className="text-muted-foreground">{g.items.join(" · ").toLowerCase()}</span>
        </div>
      ))}
      <div className="flex shrink-0 items-center gap-3 px-5 py-3">
        <span className="text-faint">license</span>
        <span className="text-muted-foreground">mit</span>
      </div>
    </div>
  );
}
