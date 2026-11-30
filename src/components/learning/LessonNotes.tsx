"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { NotebookPen } from "lucide-react";

import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const MAX_LENGTH = 10000;
const SAVE_DELAY_MS = 1000;

type Status = "saved" | "unsaved" | "saving" | "failed";

const STATUS_TEXT: Record<Status, string> = {
  saved: "Saved",
  unsaved: "Not saved yet",
  saving: "Saving…",
  failed: "Couldn't save.",
};

async function writeNote(userId: string, lessonId: string, body: string): Promise<boolean> {
  try {
    const table = createSupabaseBrowserClient().from("lesson_notes");
    const { error } = body.trim()
      ? await table.upsert(
          { user_id: userId, lesson_id: lessonId, body },
          { onConflict: "user_id,lesson_id" },
        )
      : await table.delete().eq("user_id", userId).eq("lesson_id", lessonId);

    if (error) console.error("[LESSON_NOTES]", error);
    return !error;
  } catch (error) {
    console.error("[LESSON_NOTES]", error);
    return false;
  }
}

// Saves itself a moment after typing stops. Render with key={lessonId}.
export function LessonNotes({
  userId,
  lessonId,
  initialBody,
}: {
  userId: string;
  lessonId: string;
  initialBody: string;
}) {
  const [body, setBody] = useState(initialBody);
  const [status, setStatus] = useState<Status>("saved");

  const latest = useRef(initialBody);
  const stored = useRef(initialBody);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef<Promise<void> | null>(null);

  // One save at a time, so an older request can't overwrite a newer one.
  function save(): Promise<void> {
    window.clearTimeout(timer.current);

    running.current ??= (async () => {
      while (stored.current !== latest.current) {
        const text = latest.current;
        setStatus("saving");

        if (!(await writeNote(userId, lessonId, text))) {
          setStatus("failed");
          return;
        }
        stored.current = text;
      }
      setStatus("saved");
    })().finally(() => {
      running.current = null;
    });

    return running.current;
  }

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (stored.current === latest.current) return;
      void saveRef.current();
      event.preventDefault();
    }

    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      // Leaving for another page inside the site.
      if (stored.current !== latest.current) void saveRef.current();
    };
  }, []);

  function change(value: string) {
    setBody(value);
    latest.current = value;
    setStatus("unsaved");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveRef.current(), SAVE_DELAY_MS);
  }

  return (
    <section className="mt-12 max-w-5xl rounded-2xl bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#111318]">
          <NotebookPen size={18} className="text-blue-600" /> My notes
        </h2>
        <p role="status" className={`text-xs ${status === "failed" ? "text-red-600" : "text-[#111318]/70"}`}>
          {STATUS_TEXT[status]}
          {status === "failed" && (
            <button type="button" onClick={() => void save()} className="ml-2 font-semibold text-blue-600">
              Try again
            </button>
          )}
        </p>
      </div>
      <textarea
        value={body}
        onChange={(event) => change(event.target.value)}
        onBlur={() => void save()}
        maxLength={MAX_LENGTH}
        aria-label="My notes for this lesson"
        placeholder="Write anything you want to remember. Only you can see this."
        className="mt-4 min-h-40 w-full resize-y rounded-xl bg-[#f5f5f3] p-4 text-sm leading-7 text-[#111318] outline-none transition placeholder:text-[#111318]/70 focus:bg-blue-50"
      />
      <Link href="/notes" className="mt-3 inline-block text-xs font-semibold text-blue-600 hover:text-blue-800">
        See all my notes
      </Link>
    </section>
  );
}
