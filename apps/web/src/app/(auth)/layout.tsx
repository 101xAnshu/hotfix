import { Logo } from "@/components/common/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-border bg-surface bg-grid lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_40%,transparent_10%,var(--surface)_75%)]" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Logo />
          <div className="max-w-[440px] border border-border-strong bg-background/90 p-5 font-mono text-[12.5px] leading-7 backdrop-blur">
            <div className="text-faint">03:12:41 vercel · production</div>
            <div className="text-destructive">⨯ TypeError: Cannot read properties of undefined</div>
            <div className="text-warning">hotfix ▸ root cause: missing session guard (92%)</div>
            <div className="text-mint">hotfix ▸ opened PR #142 · +3 −1</div>
            <div className="text-mint">hotfix ▸ merged from Telegram by @you</div>
          </div>
          <p className="font-mono text-[11px] uppercase tracking-wide text-faint">
            Open source · BYOK · Self-hosted
          </p>
        </div>
      </aside>
      <main className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
