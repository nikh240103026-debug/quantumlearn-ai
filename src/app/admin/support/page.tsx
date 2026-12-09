"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { Inbox, RefreshCw, Send } from "lucide-react";

import {
  AdminPage, Avatar, Badge, Button, EmptyState, ErrorState, FilterTabs, KeyValue, LoadingState, SearchBox,
  StatusBadge, apiRequest, formatDate, formatDateTime, surface, textareaClass, timeAgo, useAdminFeedback,
} from "@/components/admin/AdminUI";
import { SUPPORT_CATEGORIES, SUPPORT_STATUS } from "@/lib/support";

type Status = "open" | "answered" | "closed";
type QueueItem = { id: string; user_id: string; name: string; subject: string; category: string; status: Status; created_at: string; updated_at: string };
type Queue = { tickets: QueueItem[]; counts: Record<Status, number> };
type Message = { id: string; from_staff: boolean; body: string; created_at: string };
type Ticket = QueueItem & { email: string | null; role: string | null; memberSince: string | null; ticketCount: number; messages: Message[] };

const API = "/api/admin/support";
const categoryLabel = (id: string) => SUPPORT_CATEGORIES.find(([key]) => key === id)?.[1] ?? id;

// Stated response time for complaints (see the description): 7 days.
function overdue(t: { category: string; status: string; updated_at: string }) {
  if (t.status !== "open" || t.category !== "grievance") return false;
  return Date.now() - new Date(t.updated_at).getTime() > 7 * 86_400_000;
}

export default function AdminSupportPage() {
  return (
    <Suspense fallback={<main className="flex-1 p-10"><LoadingState /></main>}>
      <SupportInbox />
    </Suspense>
  );
}

function SupportInbox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const status = (params.get("status") as Status) || "open";
  const selected = params.get("id");
  const [search, setSearch] = useState("");
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const go = useCallback(
    (next: Record<string, string | null>) => {
      const sp = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) {
        if (v) sp.set(k, v);
        else sp.delete(k);
      }
      router.replace(`${pathname}?${sp}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ status });
      if (search) q.set("search", search);
      setQueue(await apiRequest<Queue>(`${API}?${q}`));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load requests.");
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => { void load(); }, [load]);

  return (
    <AdminPage
      title="Support"
      description="Longest wait first. Response times: complaints 7 days; content removal 36 hours; private images or impersonation 2 hours. Learners get a notification when you answer."
      actions={<Button variant="ghost" onClick={() => void load()}><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />Refresh</Button>}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <FilterTabs
          value={status}
          onChange={(v) => go({ status: v === "open" ? null : v, id: null })}
          options={(Object.keys(SUPPORT_STATUS) as Status[]).map((s) => ({ value: s, label: SUPPORT_STATUS[s], count: queue?.counts?.[s] ?? null }))}
          label="Request status"
        />
        <SearchBox value={search} onChange={setSearch} placeholder="Search subjects…" />
      </div>

      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <div className="grid gap-4 lg:grid-cols-[minmax(300px,380px)_1fr]">
        <div className={`${surface} max-h-[calc(100vh-260px)] min-h-[300px] overflow-y-auto p-2`}>
          {!queue && loading && <LoadingState rows={5} />}
          {queue && queue.tickets.length === 0 && (
            <div className="px-6 py-16 text-center text-sm text-white/45">
              <Inbox className="mx-auto mb-3 h-6 w-6 text-white/25" />
              {status === "open" ? "Inbox zero. Nobody is waiting." : "Nothing here."}
            </div>
          )}
          <ul className="space-y-1">
            {queue?.tickets.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => go({ id: t.id })}
                  className={`w-full rounded-xl px-4 py-3 text-left transition ${selected === t.id ? "bg-blue-500/15" : "hover:bg-white/[.05]"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-white/90">{t.name}</span>
                    <span className="shrink-0 text-[11px] text-white/40" title={formatDateTime(t.updated_at)}>{timeAgo(t.updated_at)}</span>
                  </div>
                  <p className="mt-1 truncate text-sm text-white/65">{t.subject}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge>{categoryLabel(t.category)}</Badge>
                    {overdue(t) && <Badge tone="danger">Overdue</Badge>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0">
          {selected ? (
            <TicketView key={selected} id={selected} onChanged={() => void load()} />
          ) : (
            <EmptyState title="Pick a request" message="Choose a request on the left to read the conversation and answer." icon={<Inbox className="h-6 w-6" />} />
          )}
        </div>
      </div>
    </AdminPage>
  );
}

function TicketView({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { toast, confirm } = useAdminFeedback();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setTicket(await apiRequest<Ticket>(`${API}?id=${encodeURIComponent(id)}`));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load this request.");
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  async function post(body: Record<string, unknown>, done: string, kind: string) {
    setBusy(kind);
    try {
      await apiRequest(API, { method: "POST", body: JSON.stringify({ id, ...body }) });
      toast(done);
      if (kind === "send") setReply("");
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work.", "error");
    } finally {
      setBusy("");
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!ticket) return <LoadingState rows={6} />;

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_260px]">
      <div className={`${surface} flex min-h-[420px] flex-col p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">{ticket.subject}</h2>
            <p className="mt-1 text-xs text-white/45">{categoryLabel(ticket.category)} · opened {formatDateTime(ticket.created_at)}</p>
          </div>
          <StatusBadge status={ticket.status === "open" ? "open" : ticket.status} />
        </div>

        <ol className="mt-5 flex-1 space-y-3">
          {ticket.messages.map((m) => (
            <li key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-3 ${m.from_staff ? "ml-auto bg-blue-600/20" : "bg-white/[.05]"}`}>
              <p className="text-[11px] text-white/45">{m.from_staff ? "QuantumLearn support" : ticket.name} · {formatDateTime(m.created_at)}</p>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-white/90">{m.body}</p>
            </li>
          ))}
        </ol>

        {ticket.status !== "closed" ? (
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (reply.trim()) void post({ message: reply }, "Answer sent. The learner was notified.", "send");
            }}
          >
            <textarea
              aria-label="Answer"
              className={`${textareaClass} min-h-32`}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && reply.trim()) void post({ message: reply }, "Answer sent. The learner was notified.", "send");
              }}
              placeholder="Write your answer… (Ctrl+Enter to send)"
              maxLength={4000}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-white/35">{reply.length}/4000</span>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  disabled={!!busy}
                  loading={busy === "close"}
                  onClick={async () => {
                    if (reply.trim() && !(await confirm({ title: "Close without sending?", message: "Your unsent answer will be lost.", confirmLabel: "Close request", tone: "danger" }))) return;
                    void post({ close: true }, "Request closed.", "close");
                  }}
                >
                  Close request
                </Button>
                <Button type="submit" variant="primary" disabled={!reply.trim() || !!busy} loading={busy === "send"}>
                  {busy !== "send" && <Send className="h-3.5 w-3.5" />}Send answer
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-white/[.03] px-4 py-3 text-sm text-white/55">
            This request is closed.
            <Button size="sm" onClick={() => void post({ reopen: true }, "Request reopened.", "reopen")} loading={busy === "reopen"}>Reopen</Button>
          </div>
        )}
      </div>

      <aside className={`${surface} h-fit space-y-4 p-5`}>
        <div className="flex items-center gap-3">
          <Avatar name={ticket.name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{ticket.name}</p>
            <p className="truncate text-xs text-white/45">{ticket.email ?? "No email"}</p>
          </div>
        </div>
        <KeyValue
          items={[
            ["Role", ticket.role],
            ["Member since", formatDate(ticket.memberSince)],
            ["Requests", ticket.ticketCount],
          ]}
        />
        <Button size="sm" href={`/admin/users/${ticket.user_id}`}>Open user profile</Button>
      </aside>
    </div>
  );
}
