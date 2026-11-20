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

/* ── Section heading (flat sections on the page canvas) ─────────────────── */

/** Title row for a section that sits directly on the page: quiet icon, hairline below. */
export function SectionHeading({
  icon,
  title,
  meta,
  actions,
  className,
}: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  /** Muted text right after the title, e.g. "PR #4". */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border/70 pb-2.5",
        className,
      )}
    >
      <h2 className="t-14 flex min-w-0 items-center gap-2 font-medium text-foreground">
        {icon ? (
          <span aria-hidden className="flex text-faint [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
        <span className="truncate">{title}</span>
        {meta ? <span className="shrink-0 font-normal text-muted-foreground">{meta}</span> : null}
      </h2>
      {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
    </header>
  );
}

/* ── Notice (inline banner) ─────────────────────────────────────────────── */

const NOTICE = {
  neutral:
    "bg-white/[0.03] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.07)] [&>svg]:text-muted-foreground",
  warning:
    "bg-warning/[0.06] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--warning)_16%,transparent)] [&>svg]:text-warning",
  danger:
    "bg-destructive/[0.06] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--destructive)_16%,transparent)] [&>svg]:text-destructive",
} as const;

/** One banner style for every "heads up" in the app: icon, one line of what and why, one action. */
export function Notice({
  tone = "neutral",
  icon,
  title,
  children,
  action,
  className,
}: {
  tone?: keyof typeof NOTICE;
  icon: React.ReactNode;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "neutral" ? undefined : "status"}
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-4 py-3 [&>svg]:size-4 [&>svg]:shrink-0",
        NOTICE[tone],
        className,
      )}
    >
      {icon}
      <p className="t-13 min-w-0 flex-1 basis-60 text-pretty text-muted-foreground">
        {title ? <span className="font-medium text-foreground">{title}</span> : null}
        {title && children ? " " : null}
        {children}
      </p>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

/* ── Icon tile ──────────────────────────────────────────────────────────── */

export type Tone = "neutral" | "mint" | "red" | "amber" | "blue" | "violet";

/* One neutral tile everywhere; the tone only tints the glyph. A row of differently
   colored tiles reads as decoration and competes with the status colors that matter. */
const TILE: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  mint: "text-mint",
  red: "text-destructive",
  amber: "text-warning",
  blue: "text-info",
  violet: "text-[#b9a3ff]",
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
        "flex shrink-0 items-center justify-center rounded-md bg-white/[0.05] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.04)]",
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
