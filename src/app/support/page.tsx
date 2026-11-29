"use client";

import { useState } from "react";
import Link from "next/link";

import { card, Empty, input, PlainPage, primary, Problem } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { SUPPORT_CATEGORIES, SUPPORT_STATUS } from "@/lib/support";

type Data = { tickets: { id: string; subject: string; status: string; updated_at: string }[] };

export default function SupportPage() {
  const { data, problem, busy, change } = useApi<Data>("/api/support");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");

  return (
    <PlainPage title="Support" intro="Ask for help and follow the answer here. Please don't include passwords or card numbers.">
      <Problem>{problem}</Problem>
      <form
        className={`${card} space-y-3`}
        onSubmit={async (event) => {
          event.preventDefault();
          if (await change("/api/support", "POST", { subject, category, message })) {
            setSubject("");
            setCategory("");
            setMessage("");
          }
        }}
      >
        <select aria-label="Topic" className={input} value={category} onChange={(e) => setCategory(e.target.value)} required>
          <option value="">Choose a topic</option>
          {SUPPORT_CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <input aria-label="Subject" className={input} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" maxLength={160} required />
        <textarea aria-label="Message" className={`${input} min-h-36`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What happened?" maxLength={4000} required />
        <button className={primary} disabled={busy}>Send</button>
      </form>
      {data?.tickets.length === 0 && <Empty>No requests yet.</Empty>}
      <ul className="space-y-2">
        {data?.tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link href={`/support/${ticket.id}`} className="flex flex-wrap justify-between gap-2 rounded-xl bg-white/[.04] px-5 py-4 text-sm transition hover:bg-white/[.09]">
              <span className="font-medium">{ticket.subject}</span>
              <span className="text-white/65">{SUPPORT_STATUS[ticket.status]} · {new Date(ticket.updated_at).toLocaleDateString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </PlainPage>
  );
}
