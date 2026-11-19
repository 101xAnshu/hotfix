import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Container({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-[1120px] px-5 sm:px-8", className)}>{children}</div>
  );
}

/** Small pixel-font label that sits above a heading. */
export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("font-pixel text-[12px] tracking-[0.08em] text-mint uppercase", className)}>
      {children}
    </div>
  );
}

export function SectionHead({
  eyebrow,
  title,
  body,
  align = "center",
  className,
  children,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  body?: React.ReactNode;
  align?: "center" | "left";
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        align === "center" ? "mx-auto max-w-[620px] items-center text-center" : "max-w-[520px]",
        className,
      )}
    >
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="text-[34px] leading-[1.06] font-medium tracking-[-0.035em] text-balance sm:text-[44px]">
        {title}
      </h2>
      {body && (
        <p className="max-w-[480px] text-[15.5px] leading-relaxed text-pretty text-muted-foreground">
          {body}
        </p>
      )}
      {children}
    </div>
  );
}

const CTA_BASE =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 px-4 text-[14px] font-medium whitespace-nowrap transition-[background-color,color,box-shadow,translate] duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:translate-x-[2px] active:translate-y-[2px]";

/* Both variants share the same hard 3px pixel edge so they line up as a pair. */
const CTA = {
  primary:
    "bg-primary text-primary-foreground shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),3px_3px_0_0_var(--cta-edge)] hover:bg-[#3ae49c] active:shadow-[inset_0_-3px_0_0_rgb(0_0_0/0.16),1px_1px_0_0_var(--cta-edge)]",
  secondary:
    "bg-card text-foreground shadow-[inset_0_0_0_1px_var(--border-strong),3px_3px_0_0_var(--cta-edge)] hover:bg-muted active:shadow-[inset_0_0_0_1px_var(--border-strong),1px_1px_0_0_var(--cta-edge)]",
} as const;

export function Cta({
  href,
  variant = "primary",
  arrow = false,
  className,
  children,
  external,
}: {
  href: string;
  variant?: keyof typeof CTA;
  arrow?: boolean;
  className?: string;
  children: React.ReactNode;
  external?: boolean;
}) {
  const cls = cn(CTA_BASE, CTA[variant], className);
  const inner = (
    <>
      {children}
      {arrow && <ArrowRightIcon className="size-4" weight="bold" />}
    </>
  );
  if (external)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls}>
        {inner}
      </a>
    );
  return (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  );
}

export { CTA, CTA_BASE };
