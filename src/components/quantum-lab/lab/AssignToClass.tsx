"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { callApi } from "@/components/ui/useApi";

type Mine = { canTeach: boolean; teaching: { id: string; name: string }[] };

const field = "bg-[#13213a] px-3 py-2 text-xs text-white outline-none focus:bg-[#1a2c4c]";

/** Adds the task just made to one of the teacher's classes. */
export default function AssignToClass({ link }: { link: string }) {
  // undefined: loading; null: signed out or unavailable.
  const [mine, setMine] = useState<Mine | null | undefined>(undefined);
  const [classId, setClassId] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    callApi<Mine>("/api/classes")
      .then((data) => active && setMine(data))
      .catch(() => active && setMine(null));
    return () => {
      active = false;
    };
  }, []);

  if (mine === undefined) return null;

  if (!mine?.canTeach) {
    return (
      <p className="mt-3 text-[11px] leading-4 text-slate-300">
        Teachers can add tasks to a class and see who solved them. <Link href="/teachers" className="font-semibold text-blue-300 hover:text-blue-200">Get teacher access</Link>
      </p>
    );
  }

  if (!mine.teaching.length) {
    return (
      <p className="mt-3 text-[11px] leading-4 text-slate-300">
        <Link href="/classes" className="font-semibold text-blue-300 hover:text-blue-200">Create a class</Link> to add this task to it and see who solves it.
      </p>
    );
  }

  return (
    <form
      className="mt-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setNote(null);
        try {
          await callApi(`/api/classes/${classId}`, "POST", { kind: "lab", link, dueOn });
          setNote({ ok: true, text: "Added. Your learners will find it in Classes." });
        } catch (error) {
          setNote({ ok: false, text: error instanceof Error ? error.message : "Couldn't add the task." });
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        <select aria-label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} required className={`${field} min-w-0 flex-1`}>
          <option value="">Add to a class…</option>
          {mine.teaching.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
        <input type="date" aria-label="Due date (optional)" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={field} />
        <button disabled={busy} className="bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60">Add</button>
      </div>
      {note && <p role="status" className={`mt-2 text-[11px] ${note.ok ? "text-emerald-200" : "text-red-200"}`}>{note.text}</p>}
    </form>
  );
}
