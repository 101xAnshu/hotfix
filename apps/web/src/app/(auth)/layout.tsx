import { Logo } from "@/components/common/logo";
import { HeartbeatArt } from "@/modules/marketing/components/heartbeat";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <main className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="flex flex-1 items-center">
          <div className="w-full max-w-[380px]">{children}</div>
        </div>
        <p className="text-xs text-faint">
          Open source · MIT · Your keys stay encrypted on your server
        </p>
      </main>
      <aside className="relative hidden overflow-hidden border-l border-border bg-surface lg:block">
        <HeartbeatArt className="absolute inset-x-0 top-[18%] h-[360px] w-full" />
        <div className="absolute inset-0 bg-dots opacity-50" />
        <div className="relative flex h-full flex-col justify-end p-12">
          <div className="max-w-[460px] rounded-xl bg-card/90 p-5 shadow-[0_0_0_1px_rgb(255_255_255/0.06)] backdrop-blur">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-mint shadow-[0_0_6px_var(--mint)]" /> HF-03K
              · resolved
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-foreground">
              Checkout crashed at 03:12. The PR with the fix was waiting before anyone woke up. One
              tap to merge.
            </p>
            <div className="mt-4 flex gap-4 font-mono text-[11.5px] text-faint">
              <span>caught 0.2s</span>
              <span>root cause 17.8s</span>
              <span className="text-mint">PR 22.6s</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
