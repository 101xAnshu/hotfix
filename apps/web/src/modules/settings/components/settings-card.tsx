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
    <section className="surface-card">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[16px] font-medium tracking-tight">{title}</h2>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {badge && (
            <span
              className={cn(
                "inline-flex h-[22px] items-center gap-1.5 rounded-md px-1.5 text-[11.5px] font-medium",
                ok ? "bg-mint/12 text-mint" : "bg-white/[0.06] text-muted-foreground",
              )}
            >
              <span className={cn("size-1.5 rounded-full", ok ? "bg-mint" : "bg-faint")} />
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
