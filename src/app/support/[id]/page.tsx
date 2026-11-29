"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { Messages, type SupportMessage } from "@/components/ui/Messages";
import { input, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { SUPPORT_STATUS } from "@/lib/support";

type Ticket = { subject: string; status: string; messages: SupportMessage[] };

export default function SupportTicketPage() {
  const { id } = useParams<{ id: string }>();
  const url = `/api/support/${id}`;
  const { data, problem, busy, change } = useApi<Ticket>(url);
  const [message, setMessage] = useState("");

  if (!data) {
    return <PlainPage title="Support">{problem ? <Problem>{problem}</Problem> : <p className="text-sm text-white/65">Loading…</p>}</PlainPage>;
  }

  return (
    <PlainPage title={data.subject} intro={SUPPORT_STATUS[data.status]}>
      <Problem>{problem}</Problem>
      <Messages messages={data.messages} learner="You" />
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await change(url, "POST", { message })) setMessage("");
        }}
      >
        <textarea aria-label="Reply" className={`${input} min-h-28`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Reply" maxLength={4000} required />
        <div className="flex flex-wrap gap-3">
          <button className={primary} disabled={busy}>Reply</button>
          {data.status !== "closed" && <button type="button" className={secondary} disabled={busy} onClick={() => void change(url, "POST", { close: true })}>Close request</button>}
          <Link href="/support" className={secondary}>All requests</Link>
        </div>
      </form>
    </PlainPage>
  );
}
