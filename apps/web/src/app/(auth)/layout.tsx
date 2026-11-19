import { rng } from "@/modules/marketing/components/iso/iso";

/** A faint wall of stack-trace fragments, the only texture on the page. */
function TraceBackdrop() {
  const r = rng(12);
  const bits = [
    "at handler",
    "TypeError",
    "src/lib/cart.ts:18",
    "undefined",
    "at POST",
    "0x1f",
    "reduce()",
    "at Object.<anonymous>",
    "ECONNREFUSED",
    "null",
    "route.ts:21",
    "HF-03K",
  ];
  const lines = Array.from({ length: 34 }, () =>
    Array.from({ length: 14 }, () => bits[Math.floor(r() * bits.length)]).join("   "),
  );
  return (
    <pre
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden font-mono text-[13px] leading-[2.1] whitespace-pre text-white/[0.03] select-none"
    >
      {lines.join("\n")}
    </pre>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#07090f] px-6 py-16">
      <TraceBackdrop />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_34%_48%_at_center,#07090f_55%,transparent_100%)]"
      />
      <div className="relative w-full max-w-[400px]">{children}</div>
      <p className="relative mt-12 text-center text-xs text-faint">
        Open source · MIT · Your keys stay encrypted on your server
      </p>
    </div>
  );
}
