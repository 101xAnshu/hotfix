import { cn } from "@/lib/utils";

export function SettingsCard({
  title,
  description,
  badge,
  ok,
  children,
  actions,
}: {
  title: string;
  description: React.ReactNode;
  badge?: string;
  ok?: boolean;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[16px] font-medium tracking-tight">{title}</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {badge && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-[10.5px] uppercase",
                ok ? "border-mint/40 text-mint" : "border-border-strong text-faint",
              )}
            >
              <span className={cn("size-1.5", ok ? "bg-mint" : "bg-faint")} />
              {badge}
            </span>
          )}
          {actions}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
