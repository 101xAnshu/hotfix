import { cn } from "@/lib/utils";

/** Page title row: title + one quiet line, actions on the trailing edge. */
export function PageHeader({
  title,
  description,
  actions,
  className,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  /** Rendered under the title row, e.g. tabs. */
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("border-b border-border/70", className)}>
      <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center gap-x-4 gap-y-3 px-6 pt-6 pb-5">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <h1 className="t-20 text-pretty font-medium text-foreground">{title}</h1>
          {description ? (
            <div className="t-13 text-pretty text-muted-foreground">{description}</div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children ? <div className="mx-auto w-full max-w-[1320px] px-6">{children}</div> : null}
    </div>
  );
}

export function PageBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("mx-auto w-full max-w-[1320px] px-6 py-6", className)}>{children}</div>;
}

/** Underline tabs that sit at the bottom edge of a PageHeader. */
export function HeaderTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div role="tablist" className="-mb-px flex gap-5">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cn(
            "t-13 relative flex h-10 items-center gap-1.5 font-medium transition-colors duration-150",
            value === t.key ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
          {t.count != null && (
            <span className="rounded-md bg-white/[0.06] px-1.5 text-[11px] tabular-nums text-muted-foreground">
              {t.count}
            </span>
          )}
          {value === t.key && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-foreground" />
          )}
        </button>
      ))}
    </div>
  );
}
