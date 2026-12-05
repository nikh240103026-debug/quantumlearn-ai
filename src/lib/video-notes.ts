export type NoteEntry = { t: number | null; text: string };

export function formatTimestamp(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

/** Keeps only well-formed notes, whatever was stored. */
export function readEntries(value: unknown): NoteEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const entry = item as Partial<NoteEntry> | null;
    if (!entry || typeof entry.text !== "string" || !entry.text.trim()) return [];
    return [{ t: typeof entry.t === "number" && Number.isFinite(entry.t) ? entry.t : null, text: entry.text }];
  });
}
