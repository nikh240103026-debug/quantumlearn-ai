"use client";

import { useEffect, useRef, useState } from "react";
import { NotebookPen, Trash2 } from "lucide-react";

import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { formatTimestamp, readEntries, type NoteEntry } from "@/lib/video-notes";

const SAVE_DELAY_MS = 800;
const MAX_TOTAL = 12000;

type Row = NoteEntry & { key: number };
type Status = "saved" | "saving" | "device" | "failed";

const STATUS_TEXT: Record<Status, string> = {
  saved: "Saved",
  saving: "Saving…",
  device: "Saved on this device only",
  failed: "Couldn't save",
};

const toEntries = (rows: Row[]): NoteEntry[] => rows.filter((row) => row.text.trim()).map(({ t, text }) => ({ t, text }));

async function store(userId: string, videoId: string, entries: NoteEntry[]): Promise<boolean> {
  try {
    const table = createSupabaseBrowserClient().from("video_notes");
    const { error } = entries.length
      ? await table.upsert({ user_id: userId, video_id: videoId, entries }, { onConflict: "user_id,video_id" })
      : await table.delete().eq("user_id", userId).eq("video_id", videoId);
    if (error) console.error("[VIDEO_NOTES]", error);
    return !error;
  } catch (error) {
    console.error("[VIDEO_NOTES]", error);
    return false;
  }
}

/** Notes with the video's time. They save themselves. Render with key={videoId}. */
export function VideoNotes({
  userId,
  videoId,
  saved,
  getTime,
  seek,
  premium = false,
}: {
  userId: string;
  videoId: string;
  saved: NoteEntry[] | null;
  getTime: () => number | null;
  seek: (seconds: number) => void;
  /** In the batch's metal (--tier variables), for the Quantum Lab Masterclass. */
  premium?: boolean;
}) {
  const tone = premium
    ? {
        panel: "from-[rgb(var(--tier-rgb)/.14)]",
        accent: "text-[var(--tier)]",
        focus: "focus-within:bg-[rgb(var(--tier-rgb)/.12)]",
        stamp: "bg-[var(--tier)] text-[var(--tier-ink)] hover:brightness-110",
      }
    : { panel: "from-blue-950/70", accent: "text-blue-300", focus: "focus-within:bg-blue-500/15", stamp: "bg-blue-600 hover:bg-blue-500" };
  const deviceKey = `ql-video-notes:${userId}:${videoId}`;
  const [rows, setRows] = useState<Row[]>(() => [...(saved ?? []), { t: null, text: "" }].map((row, key) => ({ ...row, key })));
  const [status, setStatus] = useState<Status>("saved");

  const latest = useRef(rows);
  const stored = useRef(JSON.stringify(saved ?? []));
  const nextKey = useRef(rows.length);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef<Promise<void> | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const text = () => JSON.stringify(toEntries(latest.current));

  // A copy on this device until the account has it, so nothing typed is lost.
  function keep(value: string | null): boolean {
    try {
      if (value === null) window.localStorage.removeItem(deviceKey);
      else window.localStorage.setItem(deviceKey, value);
      return true;
    } catch {
      return false;
    }
  }

  // One save at a time, so an older request can't overwrite a newer one.
  function save(): Promise<void> {
    window.clearTimeout(timer.current);
    running.current ??= (async () => {
      while (stored.current !== text()) {
        const value = text();
        const kept = keep(value);
        if (saved === null || !(await store(userId, videoId, JSON.parse(value)))) {
          setStatus(kept ? "device" : "failed");
          return;
        }
        stored.current = value;
        if (value === text()) keep(null);
      }
      setStatus("saved");
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }

  function replace(next: Row[]) {
    latest.current = next;
    setRows(next);
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveRef.current(), SAVE_DELAY_MS);
  }

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => {
    // Notes that never reached the account come back, and are sent again.
    try {
      const kept = window.localStorage.getItem(deviceKey);
      if (kept) {
        const entries = readEntries(JSON.parse(kept));
        replace([...entries, { t: null, text: "" }].map((row) => ({ ...row, key: nextKey.current++ })));
      }
    } catch {
      // Nothing usable on this device.
    }

    function leave() {
      if (stored.current !== text()) {
        keep(text());
        void saveRef.current();
      }
    }
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.clearTimeout(timer.current);
      leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mounted once per video
  }, []);

  function type(row: Row, value: string) {
    const total = toEntries(latest.current).reduce((sum, item) => sum + item.text.length, 0);
    if (total - row.text.length + value.length > MAX_TOTAL) return;
    const last = latest.current[latest.current.length - 1].key === row.key;
    // The first letter of a new note takes the video's time.
    const changed = { ...row, text: value, t: last ? getTime() : row.t };
    const next = latest.current.map((item) => (item.key === row.key ? changed : item));
    replace(last && value ? [...next, { key: nextKey.current++, t: null, text: "" }] : next);
  }

  function remove(row: Row) {
    replace(latest.current.filter((item) => item.key !== row.key));
  }

  return (
    <section aria-labelledby="video-notes" className={`order-2 flex min-h-[420px] flex-col rounded-2xl bg-gradient-to-b ${tone.panel} to-white/[.04] lg:order-3 lg:min-h-0`}>
      <div className="flex items-center justify-between gap-3 px-5 pt-5">
        <h2 id="video-notes" className="flex items-center gap-2 text-base font-semibold"><NotebookPen size={18} className={tone.accent} /> My notes</h2>
        <p role="status" className={`text-xs ${status === "failed" || status === "device" ? "text-amber-200" : "text-white/70"}`}>
          {STATUS_TEXT[status]}
          {(status === "failed" || (status === "device" && saved !== null)) && (
            <button type="button" onClick={() => void save()} className={`ml-2 font-semibold ${tone.accent}`}>Try again</button>
          )}
        </p>
      </div>
      <ol ref={list} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
        {rows.map((row, position) => {
          const last = position === rows.length - 1;
          return (
            <li key={row.key} className={`group rounded-xl p-3 transition ${last ? "bg-white/[.04]" : "bg-white/[.07]"} ${tone.focus}`}>
              {!last && (
                <div className="mb-1 flex items-center justify-between">
                  {row.t === null ? (
                    <span className="text-xs text-white/60">No time</span>
                  ) : (
                    <button type="button" onClick={() => seek(row.t ?? 0)} aria-label={`Go to ${formatTimestamp(row.t)}`} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums transition ${tone.stamp}`}>
                      {formatTimestamp(row.t)}
                    </button>
                  )}
                  <button type="button" onClick={() => remove(row)} aria-label="Delete note" className="rounded-lg p-1 text-white/60 transition hover:bg-white/10 hover:text-white">
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
              <textarea
                value={row.text}
                onChange={(event) => type(row, event.target.value)}
                onBlur={() => void save()}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  const boxes = list.current?.querySelectorAll("textarea");
                  boxes?.[boxes.length - 1]?.focus();
                }}
                aria-label={last ? "New note" : `Note ${position + 1}`}
                placeholder="Type a note. It keeps the video's time."
                className={`block w-full resize-none bg-transparent text-sm leading-6 text-white outline-none [field-sizing:content] placeholder:text-white/60 ${last ? "min-h-28" : "min-h-6"}`}
              />
            </li>
          );
        })}
      </ol>
      <p className="px-5 pb-4 text-xs text-white/60">Enter starts a new note, Shift + Enter a new line. Only you can see these.</p>
    </section>
  );
}
