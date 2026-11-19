"use client";

import type { IncidentDetailDTO } from "@hotfix/shared";
import { ChatsCircleIcon, PaperPlaneRightIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { IconTile } from "@/components/app/primitives";
import { MarkdownText } from "@/components/common/markdown-text";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useAskIncident, useIncidentMessages } from "../hooks/use-incidents";

const SUGGESTIONS = [
  "Why did this start now?",
  "Who is affected, and how badly?",
  "Is the proposed fix safe to merge?",
  "How can I reproduce it locally?",
];

/** "Ask about this incident": answers grounded in the error, diagnosis, diff and timeline. */
export function IncidentChat({ incident }: { incident: IncidentDetailDTO }) {
  const messages = useIncidentMessages(incident.id);
  const ask = useAskIncident(incident.id);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const list = messages.data ?? [];

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when the thread grows
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [list.length, pending]);

  function send(text: string) {
    const content = text.trim();
    if (!content || ask.isPending) return;
    setPending(content);
    setDraft("");
    ask.mutate(content, { onSettled: () => setPending(null) });
  }

  return (
    <section className="surface-card">
      <div className="flex min-h-[52px] items-center gap-2.5 border-b border-border/70 px-4 py-2.5">
        <IconTile tone="violet">
          <ChatsCircleIcon />
        </IconTile>
        <h2 className="t-14 font-medium text-foreground">Ask about this incident</h2>
      </div>
      <div className="max-h-[440px] space-y-3 overflow-y-auto px-4 py-4 scrollbar-thin">
        {list.length === 0 && !pending && (
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                className="rounded-full bg-white/[0.04] px-3 py-1.5 text-[12.5px] text-muted-foreground shadow-[0_0_0_1px_rgb(255_255_255/0.06)] transition-colors hover:bg-white/[0.08] hover:text-foreground"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        {list.map((m) => (
          <Bubble key={m.id} from={m.role} content={m.content} />
        ))}
        {pending && (
          <>
            <Bubble from="user" content={pending} />
            <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <Spinner className="size-3.5" /> Thinking…
            </div>
          </>
        )}
        {ask.isError && <p className="text-[13px] text-warning">{errorMessage(ask.error)}</p>}
        <div ref={endRef} />
      </div>
      <form
        className="flex items-end gap-2 border-t border-border/70 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(draft);
            }
          }}
          placeholder="Ask anything about this error, the diagnosis or the fix…"
          rows={1}
          maxLength={2000}
          className="min-h-10 resize-none"
          aria-label="Question"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!draft.trim() || ask.isPending}
          aria-label="Send"
        >
          <PaperPlaneRightIcon />
        </Button>
      </form>
    </section>
  );
}

function Bubble({ from: role, content }: { from: "user" | "assistant"; content: string }) {
  return (
    <div className={cn("flex", role === "user" && "justify-end")}>
      <div
        className={cn(
          "max-w-[88%] rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed",
          role === "user"
            ? "bg-mint/10 text-foreground"
            : "bg-white/[0.03] text-muted-foreground shadow-[0_0_0_1px_rgb(255_255_255/0.05)]",
        )}
      >
        {role === "user" ? content : <MarkdownText text={content} />}
      </div>
    </div>
  );
}
