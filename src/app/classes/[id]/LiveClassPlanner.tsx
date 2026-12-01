"use client";

import { useState } from "react";

import { card, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Session = { id: string; title: string; starts_at: string; minutes: number; meeting_url: string; recording_url: string | null; attended: string[] };

export function LiveClassPlanner({ classId, learners }: { classId: string; learners: { id: string; name: string }[] }) {
  const url = `/api/classes/${classId}/sessions`;
  const { data, problem, busy, change } = useApi<{ sessions: Session[] }>(url);
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [minutes, setMinutes] = useState("60");
  const [link, setLink] = useState("");

  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">Live classes</h2>
      <Problem>{problem}</Problem>
      <ul className="mt-4 space-y-2">
        {data?.sessions.map((session) => {
          const absent = learners.filter((learner) => !session.attended.includes(learner.id));
          return (
            <li key={session.id} className="rounded-xl bg-white/[.04] px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {session.title}
                  <span className="block text-xs text-white/65">{new Date(session.starts_at).toLocaleString()} · {session.minutes} min</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <a href={session.meeting_url} target="_blank" rel="noopener noreferrer" className={secondary}>Open</a>
                  <button type="button" className={secondary} disabled={busy} onClick={() => {
                    const recordingUrl = window.prompt("Recording link (leave empty to remove)", session.recording_url ?? "");
                    if (recordingUrl !== null) void change(url, "PATCH", { sessionId: session.id, recordingUrl });
                  }}>Recording</button>
                  <button type="button" className={secondary} disabled={busy} onClick={() => window.confirm("Delete this live class and its attendance?") && void change(`${url}?session=${session.id}`, "DELETE")}>Delete</button>
                </span>
              </div>
              <details className="mt-2 text-xs text-white/70">
                <summary className="cursor-pointer">{learners.length - absent.length} of {learners.length} joined</summary>
                {absent.length > 0 && <p className="mt-1">Not joined: {absent.map((learner) => learner.name).join(", ")}</p>}
              </details>
            </li>
          );
        })}
      </ul>
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await change(url, "POST", { title, startsAt: new Date(start).toISOString(), minutes: Number(minutes), url: link })) {
            setTitle("");
            setStart("");
            setLink("");
          }
        }}
      >
        <input aria-label="Live class title" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" maxLength={120} required />
        <input aria-label="Meeting link" type="url" className={input} value={link} onChange={(e) => setLink(e.target.value)} placeholder="Google Meet, Zoom, Teams, Webex or Jitsi link" maxLength={500} required />
        <input aria-label="Starts at" type="datetime-local" className={`${input} [color-scheme:dark]`} value={start} onChange={(e) => setStart(e.target.value)} required />
        <input aria-label="Minutes" type="number" min={10} max={480} className={input} value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
        <button className={`${primary} sm:col-span-2`} disabled={busy}>Schedule and tell learners</button>
      </form>
    </section>
  );
}
