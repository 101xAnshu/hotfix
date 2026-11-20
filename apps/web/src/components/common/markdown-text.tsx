import { Fragment } from "react";
import { cn } from "@/lib/utils";

/**
 * Tiny, safe renderer for the bits of markdown models produce in diagnoses:
 * paragraphs, bullet lists, `inline code`, **bold** and fenced code blocks.
 * No HTML is ever injected.
 */
function inline(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("`") && p.endsWith("`") ? (
      <code
        key={i}
        className="rounded-md bg-white/[0.06] px-1 py-px font-mono text-[0.88em] text-foreground"
      >
        {p.slice(1, -1)}
      </code>
    ) : p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-medium text-foreground">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

/** One line of model text with `code` and **bold**, for summaries and other single-line spots. */
export function InlineMarkdown({ text }: { text: string }) {
  return <>{inline(text)}</>;
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;

export function MarkdownText({ text, className }: { text: string; className?: string }) {
  const blocks: React.ReactNode[] = [];
  const chunks = text.split(/```[\w-]*\n?([\s\S]*?)```/g);
  chunks.forEach((chunk, idx) => {
    if (idx % 2 === 1) {
      blocks.push(
        <pre
          key={`c${idx}`}
          className="scrollbar-thin overflow-x-auto rounded-lg bg-surface shadow-[0_0_0_1px_rgb(255_255_255/0.05)] p-3 font-mono text-[12px]"
        >
          {chunk.trimEnd()}
        </pre>,
      );
      return;
    }
    for (const [pIdx, para] of chunk.split(/\n{2,}/).entries()) {
      const lines = para.split("\n").filter((l) => l.trim());
      // Group consecutive lines: list items become a list, other lines a paragraph.
      // ("**Why:**\n- a\n- b" is a paragraph followed by a list, not one run-on line.)
      const groups: { kind: "p" | "ul" | "ol"; lines: string[] }[] = [];
      for (const line of lines) {
        const kind = BULLET.test(line) ? "ul" : NUMBERED.test(line) ? "ol" : "p";
        const last = groups.at(-1);
        if (last && last.kind === kind) last.lines.push(line);
        else groups.push({ kind, lines: [line] });
      }
      for (const [gIdx, g] of groups.entries()) {
        const key = `${idx}-${pIdx}-${gIdx}`;
        if (g.kind === "p") {
          blocks.push(<p key={key}>{inline(g.lines.join(" "))}</p>);
          continue;
        }
        const List = g.kind;
        blocks.push(
          <List
            key={key}
            className={cn(
              "space-y-1 pl-5 marker:text-faint",
              List === "ul" ? "list-disc" : "list-decimal",
            )}
          >
            {g.lines.map((l, i) => (
              <li key={i}>{inline(l.replace(List === "ul" ? BULLET : NUMBERED, ""))}</li>
            ))}
          </List>,
        );
      }
    }
  });
  return (
    <div className={cn("space-y-2.5 text-sm leading-relaxed text-muted-foreground", className)}>
      {blocks}
    </div>
  );
}
