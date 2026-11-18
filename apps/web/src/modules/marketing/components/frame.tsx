import { cn } from "@/lib/utils";

/** Page column framed by two hairline rails that run the full height of the page. */
export function PageFrame({ children }: { children: React.ReactNode }) {
  return <div className="relative mx-auto max-w-[1180px] border-x border-border">{children}</div>;
}

/** Diagonal-hatched gutter between sections. */
export function Hatch({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "h-10 border-y border-border bg-[repeating-linear-gradient(135deg,var(--grid-line)_0_1px,transparent_1px_9px)]",
        className,
      )}
    />
  );
}

/** "+" crosshairs where the rails meet a horizontal rule. */
function Crosshairs() {
  return (
    <>
      <span
        aria-hidden
        className="absolute -top-[7px] -left-[7px] z-10 hidden font-mono sm:block text-xs leading-none text-faint"
      >
        +
      </span>
      <span
        aria-hidden
        className="absolute -top-[7px] -right-[7px] z-10 hidden font-mono sm:block text-xs leading-none text-faint"
      >
        +
      </span>
    </>
  );
}

export function Section({
  id,
  index,
  children,
  className,
  hatch = true,
}: {
  id?: string;
  /** Shown on the left rail, e.g. "02". */
  index?: string;
  children: React.ReactNode;
  className?: string;
  hatch?: boolean;
}) {
  return (
    <>
      {hatch && <Hatch />}
      <section id={id} className={cn("relative scroll-mt-20", className)}>
        <Crosshairs />
        {index && (
          <span
            aria-hidden
            className="absolute top-8 -left-px hidden -translate-x-full pr-3 font-mono text-[11px] text-faint xl:block"
          >
            {index}
          </span>
        )}
        {children}
      </section>
    </>
  );
}

/** Section intro: label + two-tone heading on the left, optional action on the right. */
export function SectionIntro({
  label,
  title,
  muted,
  description,
  action,
  center = false,
}: {
  label: React.ReactNode;
  title: React.ReactNode;
  muted?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  center?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-6",
        center ? "items-center text-center" : "md:flex-row md:items-end md:justify-between",
      )}
    >
      <div className={cn("max-w-[640px]", center && "flex flex-col items-center")}>
        {label}
        <h2 className="heading-section mt-5 text-[30px] sm:text-[40px]">
          <span className="text-foreground">{title}</span>
          {muted && (
            <>
              <br />
              <span className="text-muted-foreground/60">{muted}</span>
            </>
          )}
        </h2>
        {description && (
          <p className="mt-4 max-w-[520px] text-[15px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
