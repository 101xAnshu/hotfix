import { cn } from "@/lib/utils";

/** Small outlined pill that sits above a section heading. */
export function SectionLabel({
  children,
  icon,
  className,
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex h-7 items-center gap-2 border border-border bg-card/60 px-2.5 text-xs text-muted-foreground",
        className,
      )}
    >
      {icon ?? (
        <span className="size-1.5 rounded-full bg-mint shadow-[0_0_8px_var(--mint)]" aria-hidden />
      )}
      {children}
    </div>
  );
}

/** Two-tone heading: the first line in full color, the second muted. */
export function SectionHeading({
  title,
  muted,
  className,
  as: Tag = "h2",
}: {
  title: React.ReactNode;
  muted?: React.ReactNode;
  className?: string;
  as?: "h1" | "h2";
}) {
  return (
    <Tag className={cn("heading-section text-[32px] sm:text-[42px]", className)}>
      <span className="text-foreground">{title}</span>
      {muted && (
        <>
          <br />
          <span className="text-muted-foreground/70">{muted}</span>
        </>
      )}
    </Tag>
  );
}
