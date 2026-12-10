"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { AdminPage, useAdminFeedback } from "@/components/admin/AdminUI";
import { MasterclassComments } from "@/components/admin/MasterclassComments";
import { card, Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { clock, formatChapters, type Chapter } from "@/lib/masterclass";

type Lecture = {
  code: string;
  title: string;
  module: number;
  level: string;
  hasQuiz: boolean;
  video: { youtubeId: string; durationSeconds: number | null; chapters: Chapter[]; published: boolean; updatedAt: string | null; builtIn?: boolean } | null;
};

const URL = "/api/admin/masterclass";
const EMPTY = { youtube: "", length: "", chapters: "", published: true };

export default function AdminMasterclassPage() {
  const { data, problem, busy, change } = useApi<{ lectures: Lecture[] }>(URL);
  const { confirm } = useAdminFeedback();
  const [filter, setFilter] = useState<"all" | "published" | "missing">("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);

  const lectures = useMemo(
    () => (data?.lectures ?? []).filter((l) => (filter === "all" ? true : filter === "published" ? l.video : !l.video)),
    [data, filter],
  );
  const published = data?.lectures.filter((l) => l.video?.published).length ?? 0;
  const withQuiz = data?.lectures.filter((l) => l.hasQuiz).length ?? 0;

  function edit(lecture: Lecture) {
    setEditing(lecture.code);
    setForm(
      lecture.video
        ? {
            youtube: `https://youtu.be/${lecture.video.youtubeId}`,
            length: lecture.video.durationSeconds ? clock(lecture.video.durationSeconds) : "",
            chapters: formatChapters(lecture.video.chapters),
            published: lecture.video.published,
          }
        : EMPTY,
    );
  }

  return (
    <AdminPage title="Quantum Lab Masterclass" description="Add each lecture's YouTube video. A lecture without a video shows as coming soon.">
      <div className="space-y-5 text-white">
        <Problem>{problem}</Problem>
        <p className={`${card} text-sm leading-6 text-white/80`}>
          {published} of 150 lectures published · {withQuiz} have a quiz and lab exercise. Upload each video to YouTube as Public or Unlisted
          (not Private) with embedding allowed, then paste its link here. Paste the chapter lines from the video&apos;s description
          (&quot;0:00 Title&quot;, one per line); ready-made texts are in quantumlearn-youtube/uploads. The pass is sold on{" "}
          <Link href="/admin/payments" className="text-blue-300 hover:text-blue-200">Payments</Link>.
        </p>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {(["all", "published", "missing"] as const).map((value) => (
            <button key={value} type="button" onClick={() => setFilter(value)} className={filter === value ? primary : secondary}>
              {value === "all" ? "All" : value === "published" ? "With video" : "No video yet"}
            </button>
          ))}
        </div>

        {data && lectures.length === 0 && <Empty>Nothing here.</Empty>}
        <ul className="space-y-2">
          {lectures.map((lecture) => (
            <li key={lecture.code} className="rounded-xl bg-white/[.04] px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="font-mono text-blue-300">{lecture.code}</span> · {lecture.title}
                  <span className="block text-xs text-white/60">
                    Module {lecture.module} · {lecture.video ? `${lecture.video.published ? "Published" : "Hidden"}${lecture.video.builtIn ? " (built in; Save to change it)" : ""} · ${lecture.video.youtubeId}${lecture.video.durationSeconds ? ` · ${clock(lecture.video.durationSeconds)}` : ""} · ${lecture.video.chapters.length} chapters` : "No video"} · {lecture.hasQuiz ? "quiz ready" : "no quiz yet"}
                  </span>
                </span>
                <span className="flex gap-2">
                  {lecture.video && <a href={`https://youtu.be/${lecture.video.youtubeId}`} target="_blank" rel="noreferrer" className={secondary}>View</a>}
                  <button type="button" className={secondary} onClick={() => (editing === lecture.code ? setEditing(null) : edit(lecture))}>
                    {editing === lecture.code ? "Close" : lecture.video ? "Edit" : "Add video"}
                  </button>
                </span>
              </div>

              {editing === lecture.code && (
                <form
                  className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (await change(URL, "PUT", { code: lecture.code, ...form })) setEditing(null);
                  }}
                >
                  <input aria-label="YouTube link" className={input} value={form.youtube} onChange={(e) => setForm({ ...form, youtube: e.target.value })} placeholder="https://youtu.be/… or video id" required />
                  <input aria-label="Length" className={input} value={form.length} onChange={(e) => setForm({ ...form, length: e.target.value })} placeholder="Length, e.g. 8:49" />
                  <textarea aria-label="Chapters" className={`${input} min-h-40 font-mono text-xs sm:col-span-2`} value={form.chapters} onChange={(e) => setForm({ ...form, chapters: e.target.value })} placeholder={"0:00 A new kind of computer\n0:50 Feynman's problem"} />
                  <label className="flex items-center gap-2 text-sm text-white/80 sm:col-span-2">
                    <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> Show it to learners
                  </label>
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <button className={primary} disabled={busy}>{busy ? "Checking with YouTube…" : "Save"}</button>
                    {lecture.video && !lecture.video.builtIn && (
                      <button
                        type="button"
                        className={secondary}
                        disabled={busy}
                        onClick={async () => {
                          if ((await confirm({ title: `Remove the video from ${lecture.code}?`, message: "Learners' quiz and lab results stay.", confirmLabel: "Remove video", tone: "danger" })) && (await change(URL, "DELETE", { code: lecture.code }))) setEditing(null);
                        }}
                      >
                        Remove video
                      </button>
                    )}
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>

        <MasterclassComments />
      </div>
    </AdminPage>
  );
}
