"use client";

import { useState } from "react";
import { LogoMark } from "@/components/common/logo";
import { cn } from "@/lib/utils";
import { STEPS, STORY } from "../story";

const at = (k: string) => STEPS.find((s) => s.key === k)!.at.slice(0, 5);

function Avatar({ hidden }: { hidden?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-[#161616] ring-1 ring-white/10",
        hidden && "invisible",
      )}
    >
      <LogoMark className="size-3.5" />
    </span>
  );
}

/** One bot bubble, drawn the way Telegram draws it: the tail corner by the avatar, time inside. */
export function Bubble({
  children,
  time,
  last,
  name,
}: {
  children: React.ReactNode;
  time: string;
  last?: boolean;
  name?: boolean;
}) {
  return (
    <div className="flex items-end gap-2.5">
      <Avatar hidden={!last} />
      <div
        className={cn(
          "min-w-0 rounded-2xl bg-[#1c1c1c] px-3.5 pt-2.5 pb-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]",
          last && "rounded-bl-[6px]",
        )}
      >
        {name && <p className="mb-1 text-[13px] font-medium text-[#5ff0b4]">Hotfix</p>}
        {children}
        <p className="mono mt-1 text-right text-[10.5px] text-[var(--l-faint)]">{time}</p>
      </div>
    </div>
  );
}

/**
 * The bot's chat: the verified fix with a real inline keyboard (Merge and Dismiss), then what
 * Hotfix says after the merge. Tapping Merge works.
 */
export function MergeChat({ className }: { className?: string }) {
  const [choice, setChoice] = useState<"merge" | "dismiss" | null>("merge");
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Bubble time={at("pr")} name>
        <p className="text-[13.5px] leading-5 font-medium">{STORY.id} · Verified fix ready</p>
        <p className="mt-1 text-[13px] leading-[19px] text-pretty text-[#bdbdbd]">{STORY.cause}</p>
        <p className="mono mt-2 text-[11.5px] text-[var(--l-dim)]">
          PR #{STORY.pr} · <span className="text-[#5ff0b4]">+1</span>{" "}
          <span className="text-[#ff8f91]">−1</span> · CI passed
        </p>
      </Bubble>
      <div className="ml-[42px] grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setChoice("merge")}
          className={cn(
            "l-press h-9 rounded-lg text-[13px] font-medium transition-colors duration-150",
            choice === "merge"
              ? "bg-[#3eeba3]/15 text-[#5ff0b4]"
              : "bg-[#ededed] text-[#0a0a0a] hover:bg-white",
          )}
        >
          {choice === "merge" ? "✓ Merged" : "Merge"}
        </button>
        <button
          type="button"
          onClick={() => setChoice(choice === "dismiss" ? null : "dismiss")}
          className="l-press h-9 rounded-lg bg-white/[0.07] text-[13px] text-[#d4d4d4] transition-colors duration-150 hover:bg-white/[0.1]"
        >
          {choice === "dismiss" ? "Dismissed" : "Dismiss"}
        </button>
      </div>
      <div className="mt-3 flex flex-col gap-1.5">
        <Bubble time={at("merged")}>
          <p className="text-[13px] leading-[19px] text-[#d4d4d4]">
            Merged #{STORY.pr}. Watching {STORY.route} once it ships.
          </p>
        </Bubble>
        <Bubble time={at("recovered")} last>
          <p className="text-[13px] leading-[19px] text-[#d4d4d4]">
            <span className="text-[#5ff0b4]">Recovered.</span> No errors for {STORY.watchMin} min on{" "}
            {STORY.releaseSha}.
          </p>
        </Bubble>
      </div>
    </div>
  );
}
