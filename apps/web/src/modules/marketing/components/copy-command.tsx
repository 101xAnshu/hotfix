"use client";

import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { IconSwap } from "@/components/common/icon-swap";
import { cn } from "@/lib/utils";
import { CTA, CTA_BASE } from "./ui";

/** Secondary CTA that copies the install command. */
export function CopyCommand({ command, className }: { command: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(command).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      }}
      className={cn(
        CTA_BASE,
        CTA.secondary,
        "min-w-0 font-mono text-[13px] font-normal",
        className,
      )}
      aria-label={`Copy command: ${command}`}
    >
      <IconSwap
        on={copied}
        from={<CopyIcon className="size-4 opacity-60" />}
        to={<CheckIcon className="size-4 text-mint" weight="bold" />}
      />
      <span className="truncate">{command}</span>
    </button>
  );
}
