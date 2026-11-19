import { LogoMark } from "@/components/common/logo";
import { PixelField } from "./iso/pixels";
import { Container, SectionHead } from "./ui";

const OTHERS = [
  "Pages you at 3am",
  "You open the laptop",
  "You dig through logs",
  "You hunt for the line",
  "You write the fix",
  "You open the PR",
];

const HOTFIX = [
  "The diagnosis arrives with the alert",
  "Root cause, file and line named",
  "Patch checked against your branch",
  "Pull request already open",
  "Merge with one tap",
  "Back to sleep",
];

export function Compare() {
  return (
    <section className="bg-white pb-24">
      <Container>
        <SectionHead
          eyebrow="Why Hotfix"
          title={
            <>
              Error trackers tell you.
              <br className="hidden sm:block" /> Hotfix fixes it.
            </>
          }
          body="Same alert, very different night."
        />
        <div className="mx-auto mt-14 grid max-w-[880px] items-center gap-3 md:grid-cols-2 md:gap-0">
          <div className="bg-[#f4f4f2] p-7 md:my-6 md:pr-12">
            <div className="text-[16px] font-medium tracking-[-0.01em] text-muted-foreground">
              A typical error tracker
            </div>
            <ul className="mt-6 space-y-3.5">
              {OTHERS.map((o) => (
                <li key={o} className="flex items-center gap-3 text-[13.5px] text-muted-foreground">
                  <span aria-hidden className="size-2 shrink-0 bg-[#cfcfcb]" />
                  {o}
                </li>
              ))}
            </ul>
          </div>
          <div className="ink relative overflow-hidden p-7 shadow-[0_40px_80px_-40px_rgb(0_0_0/0.5)] md:py-12">
            <PixelField seed={13} count={9} className="opacity-40" />
            <div className="relative flex items-center gap-2">
              <LogoMark className="size-5 text-[#3eeba3]" />
              <span className="font-pixel text-[18px]">Hotfix</span>
            </div>
            <ul className="relative mt-6 space-y-3.5">
              {HOTFIX.map((o) => (
                <li key={o} className="flex items-center gap-3 text-[13.5px]">
                  <span aria-hidden className="size-2 shrink-0 bg-[#3eeba3]" />
                  {o}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
