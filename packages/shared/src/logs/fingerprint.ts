import { createHash } from "node:crypto";
import type { StackFrame } from "../types";
import { normalizeFramePath } from "./paths";
import { topFrame } from "./stack";

/**
 * Normalize an error message so that the "same" error groups together even when
 * it embeds ids, numbers, paths, urls or quoted values.
 */
export function normalizeMessage(message: string): string {
  return message
    .split("\n")[0]!
    .replace(/https?:\/\/[^\s'"`]+/g, "<url>")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<uuid>")
    .replace(/\b\d{4}-\d{2}-\d{2}[T ][\d:.]+Z?\b/g, "<date>")
    .replace(/\b(?:c[a-z0-9]{24}|[0-9a-f]{24}|[0-9a-f]{32,64})\b/gi, "<id>")
    .replace(/\b0x[0-9a-f]+\b/gi, "<hex>")
    .replace(/(['"`])(?:(?!\1).){1,200}\1/g, "<str>")
    .replace(/\b\d+(?:\.\d+)?\b/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export interface FingerprintInput {
  errorType?: string | null;
  message: string;
  frames: StackFrame[];
  /** Normalized route ("/users/:id"); groups errors that have no stack trace. */
  route?: string | null;
}

/** Stable 16-hex fingerprint for grouping events into incidents. */
export function fingerprint(input: FingerprintInput): string {
  const frame = topFrame(input.frames);
  // Without a stack trace, the same message on the same endpoint is the same problem.
  const location = frame
    ? `${normalizeFramePath(frame.file)}:${frame.fn ?? ""}`
    : input.route
      ? `route:${input.route}`
      : "";
  const key = [input.errorType ?? "", normalizeMessage(input.message), location].join("|");
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}
