"use client";

import { useState } from "react";
import Link from "next/link";

import { input, primary, Problem } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { COLLEGE_REQUEST, TEACHER_REQUEST } from "@/lib/teacher-access";

type Data = { tickets: { id: string; subject: string; status: string }[] };

/** Asks for teacher or college access through a support request, so the answer lands in Support. */
export function AccessRequest({ teaches }: { teaches: boolean }) {
  const { data, problem, busy, change } = useApi<Data>("/api/support");
  const [subject, setSubject] = useState(teaches ? COLLEGE_REQUEST : TEACHER_REQUEST);
  const [college, setCollege] = useState("");
  const [post, setPost] = useState("");
  const [page, setPage] = useState("");
  const [students, setStudents] = useState("");
  const [note, setNote] = useState("");

  if (!data) return problem ? <div className="mt-5"><Problem>{problem}</Problem></div> : <p className="mt-5 text-sm text-white/60">Loading…</p>;

  const waiting = data.tickets.filter((ticket) => ticket.status !== "closed" && [TEACHER_REQUEST, COLLEGE_REQUEST].includes(ticket.subject));
  const sent = waiting.some((ticket) => ticket.subject === subject);

  return (
    <div className="mt-6 space-y-3">
      <Problem>{problem}</Problem>
      {waiting.map((ticket) => (
        <p key={ticket.id} role="status" className="rounded-xl bg-emerald-400/10 p-4 text-sm text-emerald-100">
          {ticket.subject}: we have it. <Link href={`/support/${ticket.id}`} className="font-semibold underline">See the answer in Support</Link>
        </p>
      ))}
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const message = [
            `College or school: ${college}`,
            `Position: ${post}`,
            page && `Official page: ${page}`,
            students && `Number of students: ${students}`,
            note && `Note: ${note}`,
          ].filter(Boolean).join("\n");
          await change("/api/support", "POST", { subject, category: "account", message });
        }}
      >
        <select aria-label="What do you need?" className={input} value={subject} onChange={(e) => setSubject(e.target.value)}>
          {!teaches && <option value={TEACHER_REQUEST}>I want to create classes</option>}
          <option value={COLLEGE_REQUEST}>I want access for my whole college</option>
        </select>
        {!sent && (
          <>
            <input aria-label="College or school" className={input} value={college} onChange={(e) => setCollege(e.target.value)} placeholder="College or school" maxLength={160} required />
            <input aria-label="Your position" className={input} value={post} onChange={(e) => setPost(e.target.value)} placeholder="Your position and department" maxLength={160} required />
            <input aria-label="Your official page (optional)" type="url" className={input} value={page} onChange={(e) => setPage(e.target.value)} placeholder="Your official page, https://… (optional)" maxLength={300} />
            <input aria-label="Number of students (optional)" type="number" min={1} max={100000} className={input} value={students} onChange={(e) => setStudents(e.target.value)} placeholder="Number of students (optional)" />
            <textarea aria-label="Anything else (optional)" className={`${input} min-h-24`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything else we should know (optional)" maxLength={1500} />
            <button className={primary} disabled={busy}>{busy ? "Sending…" : "Send request"}</button>
          </>
        )}
      </form>
    </div>
  );
}
