import { TelegramLogoIcon } from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/common/logo";
import { cn } from "@/lib/utils";
import { STEPS, STORY } from "../story";
import { MergeChat } from "./telegram-card";
import { Container, SectionHead, type STATUS, Status, Window } from "./ui";

const at = (k: string) => STEPS.find((s) => s.key === k)!.at;

/* Errors per five minutes on the route from 05:00 to 07:50; the release lands in bin 21. */
const SERIES = [
  2, 3, 4, 3, 5, 4, 3, 4, 6, 5, 7, 6, 8, 7, 9, 8, 6, 7, 8, 6, 5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0,
];
const RELEASE = 21.6; // 06:48, in bins
const MERGE = 20.2; // 06:41
const pct = (bin: number) => `${(bin / SERIES.length) * 100}%`;

const ROWS: { at: string; tone: keyof typeof STATUS; status: string; detail: string }[] = [
  {
    at: at("recovered"),
    tone: "mint",
    status: "Recovered",
    detail: `${STORY.watchMin} min, no errors`,
  },
  {
    at: "06:48:10",
    tone: "blue",
    status: "Released",
    detail: `${STORY.releaseSha} contains #${STORY.pr}`,
  },
  { at: at("merged"), tone: "blue", status: "Merged", detail: `PR #${STORY.pr} from Telegram` },
  {
    at: at("caught"),
    tone: "red",
    status: "Failing",
    detail: `5xx at ${STORY.rateAfter}, ${STORY.events} errors`,
  },
];

function Watch() {
  return (
    <Window title={STORY.route} meta="route watch" className="h-full">
      <div className="px-5 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[24px] leading-none font-[450] tracking-[-0.02em]">No errors</p>
            <p className="mt-2 text-[12.5px] text-[var(--l-dim)]">
              {STORY.watchMin} min on {STORY.releaseSha} · {STORY.requests} requests
            </p>
          </div>
          <Status tone="mint">Recovered</Status>
        </div>
        <div
          aria-hidden
          className="mono mt-5 flex flex-col gap-1 text-[12px] leading-[18px] sm:hidden"
        >
          <span className="flex items-center gap-2 text-[#b0b0b0]">
            <span className="h-3 border-l border-dashed border-[#b0b0b0]" /> Merged 06:41
          </span>
          <span className="flex items-center gap-2 text-[#b0b0b0]">
            <span className="h-3 w-px bg-[#b0b0b0]" /> Released 06:48
          </span>
        </div>
        <div aria-hidden className="mono relative mt-6 h-4 text-[12px] leading-4 max-sm:hidden">
          <span className="absolute left-0 text-[var(--l-faint)] max-sm:hidden">
            Errors / 5 min
          </span>
          <span
            className="absolute -translate-x-full pr-1.5 text-[var(--l-dim)] max-sm:hidden"
            style={{ left: pct(MERGE) }}
          >
            Merged 06:41
          </span>
          <span
            className="absolute pl-1.5 text-[#d4d4d4] max-sm:hidden"
            style={{ left: pct(RELEASE) }}
          >
            Released 06:48
          </span>
        </div>
        <div aria-hidden className="relative mt-2 h-[72px]">
          <div className="absolute inset-0 flex items-end gap-[3px]">
            {SERIES.map((v, i) => (
              <span
                key={i}
                className={cn(
                  "flex-1 rounded-[1px]",
                  v ? (v >= 8 ? "bg-[#ff6b6e]/85" : "bg-[#ff6b6e]/50") : "h-[2px] bg-[#3eeba3]",
                )}
                style={v ? { height: `${(v / 9) * 100}%` } : undefined}
              />
            ))}
          </div>
          <span
            className="absolute -top-1 bottom-0 border-l border-dashed border-white/30"
            style={{ left: pct(MERGE) }}
          />
          <span
            className="absolute -top-1 bottom-0 w-px bg-white/70"
            style={{ left: pct(RELEASE) }}
          />
        </div>
        <div className="mono relative mt-2 h-4 text-[12px] leading-4 text-[#969696]">
          {(
            [
              ["05:00", 0],
              ["06:00", 12],
              ["07:00", 24],
            ] as const
          ).map(([t, bin]) => (
            <span
              key={t}
              className="absolute first:translate-x-0 -translate-x-1/2"
              style={{ left: pct(bin) }}
            >
              {t}
            </span>
          ))}
          <span className="absolute right-0">07:50</span>
        </div>
      </div>
      <ul className="mt-5 border-t border-white/[0.06]">
        {ROWS.map((r) => (
          <li
            key={r.status}
            className="grid min-h-11 grid-cols-[64px_92px_minmax(0,1fr)] py-2 max-sm:min-h-14 max-sm:grid-cols-[44px_88px_minmax(0,1fr)] items-center gap-3 border-b border-white/[0.05] px-5 last:border-b-0"
          >
            <span className="mono text-[12px] text-[#969696] tabular-nums">{r.at.slice(0, 5)}</span>
            <span>
              <Status tone={r.tone}>{r.status}</Status>
            </span>
            <span className="text-[13px] leading-[18px] text-[#cfcfcf] max-sm:text-[12px] sm:truncate">
              {r.detail}
            </span>
          </li>
        ))}
      </ul>
    </Window>
  );
}

export function Recovery() {
  return (
    <section id="recovery" className="l-rule py-24 max-sm:py-20">
      <Container>
        <SectionHead
          title="Merged isn't recovered."
          body="Merge from Telegram or Slack. Hotfix waits for the release, then watches the route for an error-free hour before it calls the incident recovered."
        />
        <div className="mt-14">
          <div
            role="img"
            aria-label={`Merging ${STORY.id} from Telegram, then the route watch for ${STORY.route}: errors until the merge at 06:41 and the release of ${STORY.releaseSha} at 06:48, then no errors for ${STORY.watchMin} minutes until it is marked recovered at 07:48.`}
            className="relative grid items-stretch gap-10 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] min-[960px]:gap-20"
          >
            <Window
              title={
                <span className="flex items-center gap-1.5">
                  <TelegramLogoIcon aria-hidden weight="fill" className="size-3.5" />
                  Hotfix bot
                </span>
              }
              meta="Telegram"
              className="h-full"
            >
              <MergeChat className="p-5" />
            </Window>
            <span
              aria-hidden
              className="absolute top-1/2 left-[calc(100%*1/2.2)] hidden h-px w-20 -translate-x-1/2 bg-white/[0.13] min-[960px]:block"
            />
            <span
              aria-hidden
              className="absolute top-1/2 left-[calc(100%*1/2.2)] hidden size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[10px] border border-white/[0.1] bg-[#121212] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)] min-[960px]:flex"
            >
              <LogoMark className="size-4" />
            </span>
            <div className="pointer-events-none select-none">
              <Watch />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
