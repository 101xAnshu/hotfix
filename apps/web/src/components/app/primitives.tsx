import { cn } from "@/lib/utils";

/* ── Card ───────────────────────────────────────────────────────────────── */

/** Raised surface on the app canvas: hairline ring instead of a heavy border. */
export function Card({ className, children, ...props }: React.ComponentProps<"section">) {
  return (
    <section className={cn("surface-card flex min-w-0 flex-col", className)} {...props}>
      {children}
    </section>
  );
}

export function CardHeader({
  icon,
  title,
  description,
  actions,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex min-h-[52px] items-center gap-3 border-b border-border/70 px-4 py-2.5",
        className,
      )}
    >
      {icon}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h3 className="t-14 truncate font-medium text-foreground">{title}</h3>
        {description ? <p className="t-12 truncate text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/* ── Icon tile ──────────────────────────────────────────────────────────── */

export type Tone = "neutral" | "mint" | "red" | "amber" | "blue" | "violet";

const TILE: Record<Tone, string> = {
  neutral: "bg-white/[0.06] text-muted-foreground",
  mint: "bg-mint/12 text-mint",
  red: "bg-destructive/12 text-destructive",
  amber: "bg-warning/12 text-warning",
  blue: "bg-info/12 text-info",
  violet: "bg-[#a78bfa]/12 text-[#b9a3ff]",
};

/** Small tinted square that carries a section's icon. */
export function IconTile({
  tone = "neutral",
  size = "md",
  children,
  className,
}: {
  tone?: Tone;
  size?: "sm" | "md";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]",
        size === "md" ? "size-7 [&_svg]:size-4" : "size-5 [&_svg]:size-3",
        TILE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ── Tag ────────────────────────────────────────────────────────────────── */

const TAG: Record<Tone, string> = {
  neutral: "bg-white/[0.06] text-muted-foreground",
  mint: "bg-mint/10 text-mint",
  red: "bg-destructive/10 text-destructive",
  amber: "bg-warning/10 text-warning",
  blue: "bg-info/10 text-info",
  violet: "bg-[#a78bfa]/10 text-[#b9a3ff]",
};

/** Soft tinted label. Color is never the only signal: always pair it with text. */
export function Tag({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap [&_svg]:size-3",
        TAG[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/* ── Stat tile ──────────────────────────────────────────────────────────── */

export function StatTile({
  icon,
  label,
  value,
  hint,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 p-4", className)}>
      <span className="flex items-center gap-2">
        {icon}
        <span className="t-13 truncate text-muted-foreground">{label}</span>
      </span>
      <span className="t-28 font-medium text-foreground">{value}</span>
      {hint ? <span className="t-12 truncate text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

/* ── Empty state ────────────────────────────────────────────────────────── */

export function EmptyState({
  icon,
  title,
  hint,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 px-6 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <span className="mb-1 flex size-9 items-center justify-center rounded-[10px] bg-white/[0.05] text-faint [&_svg]:size-4">
          {icon}
        </span>
      ) : null}
      <p className="t-14 font-medium text-foreground">{title}</p>
      {hint ? <p className="t-12 max-w-[300px] text-pretty text-muted-foreground">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ── Section label (sidebar groups, small headings) ─────────────────────── */

export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("t-12 px-2 font-medium text-faint", className)}>{children}</div>;
}
