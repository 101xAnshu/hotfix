"use client";

import { CheckIcon, CopyIcon, TerminalIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { cn } from "@/lib/utils";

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
        "group inline-flex h-10 min-w-0 max-w-full items-center gap-2.5 border border-border bg-card px-3.5 font-mono text-[12.5px] text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground",
        className,
      )}
      aria-label={`Copy command: ${command}`}
    >
      <TerminalIcon className="size-4 text-mint" />
      <span className="truncate">{command}</span>
      {copied ? (
        <CheckIcon className="size-3.5 text-mint" />
      ) : (
        <CopyIcon className="size-3.5 opacity-50 group-hover:opacity-100" />
      )}
    </button>
  );
}
