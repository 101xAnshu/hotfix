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
      if (lines.length === 0) continue;
      const key = `${idx}-${pIdx}`;
      if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
        blocks.push(
          <ul key={key} className="list-disc space-y-1 pl-5 marker:text-faint">
            {lines.map((l, i) => (
              <li key={i}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""))}</li>
            ))}
          </ul>,
        );
      } else {
        blocks.push(<p key={key}>{inline(lines.join(" "))}</p>);
      }
    }
  });
  return (
    <div className={cn("space-y-2.5 text-sm leading-relaxed text-muted-foreground", className)}>
      {blocks}
    </div>
  );
}
