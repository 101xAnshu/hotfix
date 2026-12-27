import { StringDecoder } from "node:string_decoder";
import { type DetectedError, ErrorDetector, fingerprint } from "@hotfix/shared/logs";

/**
 * Turns a stream of log lines into de-duplicated errors.
 * Flushes a pending stack trace after a short idle gap so tailing works.
 */
export class LogWatcher {
  private detector: ErrorDetector;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSeen = new Map<string, number>();

  constructor(
    private readonly onError: (err: DetectedError, fp: string) => void,
    private readonly opts: { dedupeMs?: number; idleMs?: number } = {},
  ) {
    this.detector = new ErrorDetector((err) => this.emit(err));
  }

  private emit(err: DetectedError) {
    const fp = fingerprint(err);
    const now = Date.now();
    const dedupeMs = this.opts.dedupeMs ?? 60_000;
    const prev = this.lastSeen.get(fp);
    // Re-inserting keeps the map ordered by last sighting, so expired entries are at the front.
    this.lastSeen.delete(fp);
    this.lastSeen.set(fp, now);
    for (const [key, seen] of this.lastSeen) {
      if (now - seen < dedupeMs || key === fp) break;
      this.lastSeen.delete(key);
    }
    if (prev && now - prev < dedupeMs) return;
    this.onError(err, fp);
  }

  feed(chunk: string) {
    for (const line of chunk.split(/\r?\n/)) {
      if (line.length > 0) this.detector.feed(line);
    }
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.detector.busy) {
      this.idleTimer = setTimeout(() => this.detector.flush(), this.opts.idleMs ?? 400);
    }
  }

  flush() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.detector.flush();
  }
}

/** Splits a byte stream into complete lines (keeps partial lines until the next chunk). */
export function lineSplitter(onLines: (text: string) => void) {
  // Holds back a character whose bytes are split between two chunks.
  const decoder = new StringDecoder("utf8");
  let partial = "";
  const add = (text: string) => {
    // `partial` never contains a newline, so only the new text needs searching.
    const idx = text.lastIndexOf("\n");
    if (idx === -1) {
      partial += text;
      return;
    }
    const complete = partial + text.slice(0, idx);
    partial = text.slice(idx + 1);
    onLines(complete);
  };
  return {
    push(chunk: Buffer | string) {
      add(typeof chunk === "string" ? chunk : decoder.write(chunk));
    },
    end() {
      add(decoder.end());
      if (partial) onLines(partial);
      partial = "";
    },
  };
}
