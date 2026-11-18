import { cn } from "@/lib/utils";

/** ■ HOW IT WORKS — mint square + mono uppercase label. */
export function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 font-mono text-xs uppercase tracking-wide text-muted-foreground",
        className,
      )}
    >
      <span className="size-2.5 bg-mint" aria-hidden />
      {children}
    </div>
  );
}
