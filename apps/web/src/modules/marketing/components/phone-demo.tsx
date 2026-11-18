import { TelegramLogoIcon } from "@phosphor-icons/react/dist/ssr";
import { SectionLabel } from "@/components/common/section-label";

function TelegramMessage() {
  return (
    <div className="mx-auto w-[300px] border border-border-strong bg-[#0e1621] p-2.5 shadow-2xl sm:w-[320px]">
      <div className="mb-2 flex items-center gap-2 border-b border-white/5 px-1 pb-2">
        <div className="flex size-7 items-center justify-center bg-mint text-[11px] font-semibold text-primary-foreground">
          HF
        </div>
        <div className="leading-tight">
          <div className="text-[13px] text-white">Hotfix</div>
          <div className="text-[10px] text-[#6c7883]">bot</div>
        </div>
        <TelegramLogoIcon className="ml-auto size-4 text-[#2aabee]" />
      </div>
      <div className="bg-[#182533] p-3 text-[12.5px] leading-[1.45] text-[#e9edf0]">
        <div>
          🩹 <b>Fix ready to merge</b>
        </div>
        <div className="font-semibold">HF-03K · Checkout crashes on empty cart</div>
        <div className="text-[11.5px] italic text-[#8a9aa9]">
          acme-shop · production · 214 events · high
        </div>
        <div className="mt-2.5 font-semibold">Root cause</div>
        <div className="text-[#c8d1d9]">
          <code className="bg-black/30 px-1 text-[11.5px]">calcTotal()</code> reduces{" "}
          <code className="bg-black/30 px-1 text-[11.5px]">cart.items</code> without an initial
          value, so an empty cart throws. Introduced in{" "}
          <code className="bg-black/30 px-1 text-[11.5px]">7c1e9a</code>.
        </div>
        <div className="mt-2.5 bg-black/25 px-1.5 py-1 font-mono text-[11px] text-[#9fb4c4]">
          PR #318 · +1 −1 in 1 file · 94% confidence
        </div>
        <div className="mt-1 text-right text-[10px] text-[#6c7883]">03:12 ✓✓</div>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1 text-[12px] text-white">
        <div className="bg-[#2b5278]/70 py-2 text-center">✅ Merge</div>
        <div className="bg-[#2b5278]/70 py-2 text-center">🙈 Dismiss</div>
        <div className="bg-[#2b5278]/70 py-2 text-center">🔗 PR #318</div>
        <div className="bg-[#2b5278]/70 py-2 text-center">📋 Details</div>
      </div>
    </div>
  );
}

export function PhoneDemo() {
  return (
    <section className="border-b border-border">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 py-24 md:grid-cols-2">
        <div>
          <SectionLabel>On call, from your pocket</SectionLabel>
          <h2 className="heading-section mt-5 text-[34px] sm:text-[44px]">
            3am page?
            <br />
            Tap merge. Go back to sleep.
          </h2>
          <p className="mt-5 max-w-[460px] text-[16px] leading-relaxed text-muted-foreground">
            Every incident lands in Telegram, Slack or Discord with the root cause, the patch size
            and a confidence score. Merge, dismiss or open the PR in one tap — buttons work even
            when Hotfix runs on your laptop, no tunnel needed.
          </p>
          <dl className="mt-10 grid max-w-[460px] grid-cols-3 border border-border">
            {[
              ["~40s", "error → PR"],
              ["1 tap", "to merge"],
              ["$0", "platform fee"],
            ].map(([v, l]) => (
              <div key={l} className="border-r border-border p-4 last:border-r-0">
                <dt className="heading-section text-2xl text-foreground">{v}</dt>
                <dd className="mt-1 font-mono text-[11px] uppercase text-faint">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative flex justify-center border border-border bg-grid py-14">
          <TelegramMessage />
        </div>
      </div>
    </section>
  );
}
