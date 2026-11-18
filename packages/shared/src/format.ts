/** Browser-safe helpers shared by UI, CLI and notifications. */

export function maskSecret(value: string | null | undefined, visible = 4): string | null {
  if (!value) return null;
  if (value.length <= visible * 2) return "•".repeat(value.length);
  return `${value.slice(0, visible)}••••${value.slice(-visible)}`;
}

export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1))}…`;
}

/** "HF-1A2B" style short id derived from a sequence number. */
export function formatShortId(seq: number): string {
  return `HF-${seq.toString(36).toUpperCase().padStart(3, "0")}`;
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "project"
  );
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
