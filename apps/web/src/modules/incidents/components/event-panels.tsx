"use client";

import type { EventDTO, IncidentDetailDTO, StackFrame } from "@hotfix/shared";
import { CaretRightIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { CodeBlock } from "@/components/common/code-block";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";
import { useIncidentEvents } from "../hooks/use-incidents";

function githubBlobUrl(incident: IncidentDetailDTO, frame: StackFrame): string | null {
  if (!frame.inApp) return null;
  const path = frame.file
    .replace(/^(file:\/\/|webpack-internal:\/\/\/|\((rsc|ssr|app-pages-browser)\)\/|\.\/)+/g, "")
    .replace(/^\/(var\/task|app|usr\/src\/app|workspace)\//, "")
    .replace(/^\/+/, "");
  if (!/\.(t|j)sx?$|\.py$|\.go$|\.m?js$/.test(path)) return null;
  return `https://github.com/${incident.repo.owner}/${incident.repo.name}/blob/${incident.repo.defaultBranch}/${path}${frame.line ? `#L${frame.line}` : ""}`;
}

function Frames({ incident, frames }: { incident: IncidentDetailDTO; frames: StackFrame[] }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? frames : frames.filter((f) => f.inApp).slice(0, 12);
  const hidden = frames.length - visible.length;
  return (
    <div className="border border-border bg-surface font-mono text-[12px]">
      {visible.map((f, i) => {
        const url = githubBlobUrl(incident, f);
        return (
          <div
            key={i}
            className={cn(
              "flex gap-3 border-b border-border px-3 py-2 last:border-b-0",
              !f.inApp && "opacity-50",
            )}
          >
            <span className="w-5 shrink-0 text-right text-faint">{i}</span>
            <div className="min-w-0">
              <div className="text-foreground">{f.fn ?? "<anonymous>"}</div>
              <div className="truncate text-faint">
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-mint hover:underline"
                  >
                    {f.file}
                    {f.line ? `:${f.line}` : ""}
                  </a>
                ) : (
                  <>
                    {f.file}
                    {f.line ? `:${f.line}` : ""}
                  </>
                )}
              </div>
            </div>
            {f.inApp && (
              <span className="ml-auto shrink-0 text-[10px] uppercase text-mint">app</span>
            )}
          </div>
        );
      })}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full px-3 py-2 text-left text-[11px] uppercase text-faint hover:text-foreground"
        >
          + {hidden} framework frames
        </button>
      )}
    </div>
  );
}

function EventItem({ event }: { event: EventDTO }) {
  return (
    <Collapsible className="border-b border-border last:border-b-0">
      <CollapsibleTrigger className="group flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
        <CaretRightIcon className="size-3.5 shrink-0 text-faint transition-transform group-data-[state=open]:rotate-90" />
        <span className="w-16 shrink-0 font-mono text-[10.5px] uppercase text-faint">
          {event.source}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">{event.message.split("\n")[0]}</span>
        <span className="shrink-0 font-mono text-[11px] text-faint">
          {timeAgo(event.occurredAt)}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 px-4 pb-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-[11px] sm:grid-cols-4">
          {[
            ["env", event.environment],
            ["release", event.release?.slice(0, 12)],
            ["service", event.service],
            ["at", new Date(event.occurredAt).toLocaleString()],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="uppercase text-faint">{k}</dt>
              <dd className="truncate text-muted-foreground">{v || "—"}</dd>
            </div>
          ))}
        </dl>
        {event.url && <div className="truncate font-mono text-[11px] text-info">{event.url}</div>}
        {event.stack && <CodeBlock code={event.stack} title="stack" />}
        {event.metadata && Object.keys(event.metadata).length > 0 && (
          <CodeBlock code={JSON.stringify(event.metadata, null, 2)} title="metadata" />
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function EventPanels({ incident }: { incident: IncidentDetailDTO }) {
  const [tab, setTab] = useState("stack");
  const events = useIncidentEvents(incident.id, tab === "events");
  const wrap = useUiStore((s) => s.wrapCode);
  const latest = incident.latestEvent;

  return (
    <section className="border border-border bg-card">
      <Tabs value={tab} onValueChange={setTab}>
        <div className="border-b border-border px-3 pt-3">
          <TabsList variant="line">
            <TabsTrigger value="stack">Stack trace</TabsTrigger>
            <TabsTrigger value="raw">Raw</TabsTrigger>
            <TabsTrigger value="events">Events ({incident.occurrences})</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="stack" className="p-4">
          {latest?.frames.length ? (
            <Frames incident={incident} frames={latest.frames} />
          ) : (
            <p className="text-sm text-muted-foreground">This error came without a stack trace.</p>
          )}
        </TabsContent>
        <TabsContent value="raw" className="p-4">
          <CodeBlock
            code={latest?.stack ?? incident.message}
            title={latest?.errorType ?? "message"}
            wrap={wrap}
          />
        </TabsContent>
        <TabsContent value="events">
          {events.isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : (
            events.data?.map((e) => <EventItem key={e.id} event={e} />)
          )}
          {incident.occurrences > (events.data?.length ?? 0) && events.data && (
            <p className="border-t border-border px-4 py-2.5 font-mono text-[11px] text-faint">
              Showing the latest {events.data.length} of {incident.occurrences} events (samples are
              capped per incident).
            </p>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}
