"use client";

import { useState } from "react";

import { AdminPage } from "@/components/admin/AdminUI";
import { Messages, type SupportMessage } from "@/components/ui/Messages";
import { Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { SUPPORT_CATEGORIES, SUPPORT_STATUS } from "@/lib/support";

type Queue = { tickets: { id: string; subject: string; category: string; updated_at: string }[] };
type Ticket = { id: string; subject: string; status: string; name: string; messages: SupportMessage[] };

const URL = "/api/admin/support";
const label = (id: string) => SUPPORT_CATEGORIES.find(([key]) => key === id)?.[1] ?? id;

function TicketView({ id, back }: { id: string; back: () => void }) {
  const { data, problem, busy, change } = useApi<Ticket>(`${URL}?id=${id}`);
  const [message, setMessage] = useState("");
  return (
    <div className="space-y-4">
      <button type="button" className={secondary} onClick={back}>Back</button>
      <Problem>{problem}</Problem>
      {data && (
        <>
          <h2 className="text-lg font-semibold text-white">{data.subject} <span className="text-sm font-normal text-white/65">{SUPPORT_STATUS[data.status]}</span></h2>
          <Messages messages={data.messages} learner={data.name} />
          <form
            className="space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await change(URL, "POST", { id, message })) setMessage("");
            }}
          >
            <textarea aria-label="Answer" className={`${input} min-h-28`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Answer" maxLength={4000} required />
            <div className="flex gap-3">
              <button className={primary} disabled={busy}>Send answer</button>
              <button type="button" className={secondary} disabled={busy} onClick={() => void change(URL, "POST", { id, close: true })}>Close</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

function List({ status, open }: { status: string; open: (id: string) => void }) {
  const { data, problem } = useApi<Queue>(`${URL}?status=${status}`);
  return (
    <>
      <Problem>{problem}</Problem>
      {data?.tickets.length === 0 && <Empty>Nothing here.</Empty>}
      <ul className="space-y-2">
        {data?.tickets.map((ticket) => (
          <li key={ticket.id}>
            <button type="button" onClick={() => open(ticket.id)} className="flex w-full flex-wrap justify-between gap-2 rounded-xl bg-white/[.04] px-5 py-4 text-left text-sm text-white hover:bg-white/[.09]">
              <span>{ticket.subject}</span>
              <span className="text-white/65">{label(ticket.category)} · {new Date(ticket.updated_at).toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function AdminSupportPage() {
  const [status, setStatus] = useState("open");
  const [id, setId] = useState("");
  return (
    <AdminPage title="Support" description="Longest wait first. Complaints: 7 days; content removal: 36 hours; private images or impersonation: 2 hours. Learners get a notification when you answer.">
      {id ? (
        <TicketView id={id} back={() => setId("")} />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {Object.entries(SUPPORT_STATUS).map(([key, text]) => (
              <button key={key} type="button" aria-pressed={status === key} className={status === key ? primary : secondary} onClick={() => setStatus(key)}>{text}</button>
            ))}
          </div>
          <List key={status} status={status} open={setId} />
        </div>
      )}
    </AdminPage>
  );
}
