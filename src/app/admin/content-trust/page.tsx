"use client";

import { useState } from "react";

import { AdminPage, useAdminFeedback } from "@/components/admin/AdminUI";
import { card, Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

const API = "/api/admin/content-trust";
const FIELDS = [
  ["author", "Author", 120],
  ["reviewer", "Reviewed by", 120],
  ["reviewer_title", "Reviewer's title, such as Professor of Physics", 160],
  ["youtube_id", "YouTube link", 200],
] as const;

type Editorial = { lesson_id: string; reviewed_on: string | null; sources: string | null } & Record<
  (typeof FIELDS)[number][0],
  string | null
>;
type Trust = {
  lessons: { id: string; title: string }[];
  editorial: Editorial[];
  corrections: { id: string; place: string; description: string; corrected_on: string }[];
};
type Change = (url: string, method: string, body?: unknown) => Promise<boolean>;

export default function ContentTrustPage() {
  const { data, problem, busy, change } = useApi<Trust>(API);
  const { confirm } = useAdminFeedback();
  const [lessonId, setLessonId] = useState("");
  const [place, setPlace] = useState("");
  const [description, setDescription] = useState("");

  return (
    <AdminPage title="Lesson sources" description="Shown to learners. Only name a reviewer who really reviewed the lesson and agreed to be named.">
      <div className="space-y-6">
        <Problem>{problem}</Problem>
        {!data && !problem && <p className="text-sm text-white/60">Loading…</p>}
        {data && (
          <>
            <section className={card}>
              <select aria-label="Lesson" className={input} value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
                <option value="">Choose a lesson</option>
                {data.lessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.title}
                    {data.editorial.some((row) => row.lesson_id === lesson.id && row.reviewer) ? " (reviewed)" : ""}
                  </option>
                ))}
              </select>
              {lessonId && (
                <EditorialForm
                  key={lessonId}
                  lessonId={lessonId}
                  row={data.editorial.find((row) => row.lesson_id === lessonId)}
                  busy={busy}
                  change={change}
                />
              )}
            </section>

            <section className={card}>
              <h2 className="text-sm font-semibold text-white">Publish a correction</h2>
              <form
                className="mt-3 space-y-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (await change(API, "POST", { place, description })) {
                    setPlace("");
                    setDescription("");
                  }
                }}
              >
                <input aria-label="Where" className={input} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Where, such as Lesson 4" maxLength={160} required />
                <textarea aria-label="What changed" className={`${input} min-h-20`} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was wrong, and what it says now" maxLength={2000} required />
                <button className={primary} disabled={busy}>Publish</button>
              </form>
              <ul className="mt-5 space-y-2">
                {data.corrections.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-4 rounded-xl bg-white/[.04] p-4 text-sm text-white/75">
                    <span className="min-w-0 break-words">{item.corrected_on} · {item.place}: {item.description}</span>
                    <button type="button" className={secondary} disabled={busy} onClick={async () => { if (await confirm({ title: "Delete this correction?", message: "It disappears from the public corrections page.", confirmLabel: "Delete", tone: "danger" })) void change(`${API}?id=${item.id}`, "DELETE"); }}>Delete</button>
                  </li>
                ))}
              </ul>
              {data.corrections.length === 0 && <div className="mt-4"><Empty>No corrections published.</Empty></div>}
            </section>
          </>
        )}
      </div>
    </AdminPage>
  );
}

function EditorialForm({ lessonId, row, busy, change }: { lessonId: string; row?: Editorial; busy: boolean; change: Change }) {
  const [values, setValues] = useState<Record<string, string>>(() => ({
    reviewed_on: row?.reviewed_on ?? "",
    sources: row?.sources ?? "",
    ...Object.fromEntries(FIELDS.map(([key]) => [key, row?.[key] ?? ""])),
  }));
  const [saved, setSaved] = useState(false);
  const set = (key: string, value: string) => {
    setSaved(false);
    setValues((current) => ({ ...current, [key]: value }));
  };

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaved(await change(API, "PUT", { lesson_id: lessonId, ...values }));
      }}
    >
      {FIELDS.map(([key, label, max]) => (
        <input key={key} aria-label={label} className={input} value={values[key]} onChange={(e) => set(key, e.target.value)} placeholder={label} maxLength={max} />
      ))}
      <label className="block text-xs text-white/60">
        Last reviewed
        <input type="date" className={`${input} mt-1 [color-scheme:dark]`} value={values.reviewed_on} onChange={(e) => set("reviewed_on", e.target.value)} />
      </label>
      <textarea aria-label="Sources, one per line" className={`${input} min-h-28`} value={values.sources} onChange={(e) => set("sources", e.target.value)} placeholder="Sources, one per line" maxLength={4000} />
      <button className={primary} disabled={busy}>Save</button>
      {saved && <p role="status" className="text-sm text-emerald-200">Saved.</p>}
    </form>
  );
}
