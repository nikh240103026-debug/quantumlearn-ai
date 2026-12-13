"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleHelp, Clock3, Flag, Loader2, MessageCircle, MessagesSquare, Reply, Send, Trash2, X } from "lucide-react";

import type { Marker } from "@/components/masterclass/MasterclassPlayer";
import { callApi } from "@/components/ui/useApi";
import { clock } from "@/lib/masterclass";
import {
  COMMENT_MAX,
  initials,
  timeAgo,
  toThreads,
  type CommentKind,
  type CommentThread,
  type LectureComment,
} from "@/lib/masterclass-comments";
import { railTarget } from "@/lib/masterclass-sections";

type Loaded = { ready: boolean; team: boolean; comments: LectureComment[] };
type Filter = "all" | "doubts" | "now";

const FIRST_SHOWN = 20;
const NEAR_SECONDS = 20;

/**
 * Comments and doubts, each at a moment of the video. Anyone signed in can
 * read and write them; the team (admins and tutors) answers doubts.
 */
export function LectureComments({
  code,
  now,
  getTime,
  seek,
  onMarkers,
}: {
  code: string;
  /** Where the video is, in seconds. */
  now: number;
  getTime(): number | null;
  seek(seconds: number): void;
  onMarkers(markers: Marker[]): void;
}) {
  const [data, setData] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [all, setAll] = useState(false);

  useEffect(() => {
    let active = true;
    callApi<Loaded>(`/api/masterclass/${code}/comments`)
      .then((result) => active && setData(result))
      .catch((error: Error) => active && setProblem(error.message));
    return () => {
      active = false;
    };
  }, [code]);

  const comments = useMemo(() => data?.comments ?? [], [data]);
  const threads = useMemo(() => toThreads(comments), [comments]);

  useEffect(() => {
    onMarkers(comments.filter((comment) => comment.t !== null && !comment.hidden).map((comment) => ({ t: comment.t ?? 0, kind: comment.kind })));
  }, [comments, onMarkers]);

  const change = (update: (list: LectureComment[]) => LectureComment[]) =>
    setData((current) => (current ? { ...current, comments: update(current.comments) } : current));

  const shown = threads.filter((thread) =>
    filter === "doubts" ? thread.kind === "doubt" : filter === "now" ? thread.t !== null && Math.abs(thread.t - now) <= NEAR_SECONDS : true,
  );
  const doubts = threads.filter((thread) => thread.kind === "doubt").length;
  const open = threads.filter((thread) => thread.kind === "doubt" && !thread.resolved).length;

  return (
    <section {...railTarget("comments")} aria-labelledby="comments-title" className="scroll-mt-24 rounded-2xl bg-gradient-to-br from-[rgb(var(--tier-rgb)/.08)] to-white/[.03] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="comments-title" className="flex items-center gap-2 text-base font-semibold">
          <MessagesSquare size={18} className="text-[var(--tier)]" /> Comments &amp; doubts
          {data?.ready && <span className="text-sm font-normal text-white/55">{comments.filter((c) => !c.parentId).length}</span>}
        </h2>
        {data?.ready && threads.length > 0 && (
          <div role="group" aria-label="Show" className="flex gap-1 rounded-full bg-white/[.05] p-1 text-xs">
            {(
              [
                ["all", "All"],
                ["doubts", `Doubts${doubts ? ` · ${open} open` : ""}`],
                ["now", `Near ${clock(now)}`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                aria-pressed={filter === id}
                className={`rounded-full px-3 py-1 font-medium transition ${filter === id ? "bg-[var(--tier)] text-[var(--tier-ink)]" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {problem ? (
        <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-100">{problem}</p>
      ) : !data ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-white/60"><Loader2 size={15} className="animate-spin" /> Loading comments…</p>
      ) : !data.ready ? (
        <div className="mt-4 rounded-xl bg-white/[.04] p-4 text-sm leading-6 text-white/75">
          {data.team ? (
            <>
              <p className="font-semibold text-white">Comments are switched off: their database tables don&apos;t exist yet.</p>
              <p className="mt-1">
                Run <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">supabase/migrations/20261203000000_masterclass_comments.sql</code> in the
                Supabase SQL editor, then reload this page. Only the team sees this note.
              </p>
            </>
          ) : (
            <p>Comments and doubts aren&apos;t switched on yet. They&apos;ll open here soon.</p>
          )}
        </div>
      ) : (
        <>
          <Composer
            code={code}
            getTime={getTime}
            onPosted={(comment) => {
              change((list) => [...list, comment]);
              setFilter("all");
            }}
          />

          {shown.length === 0 ? (
            <p className="mt-5 px-1 text-sm text-white/60">
              {threads.length === 0
                ? "No comments yet. Pause where something is unclear and ask: your doubt keeps that moment of the video."
                : filter === "doubts"
                  ? "No doubts on this lecture yet."
                  : `Nothing within ${NEAR_SECONDS} seconds of ${clock(now)}.`}
            </p>
          ) : (
            <ol className="mt-5 space-y-3">
              {(all ? shown : shown.slice(0, FIRST_SHOWN)).map((thread) => (
                <Thread key={thread.id} code={code} thread={thread} team={data.team} now={now} seek={seek} change={change} />
              ))}
            </ol>
          )}
          {!all && shown.length > FIRST_SHOWN && (
            <button type="button" onClick={() => setAll(true)} className="mt-3 w-full rounded-xl bg-white/[.05] py-2 text-sm font-semibold text-white/80 transition hover:bg-white/10">
              Show all {shown.length}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Composer({
  code,
  getTime,
  onPosted,
  parentId,
  onCancel,
}: {
  code: string;
  getTime(): number | null;
  onPosted(comment: LectureComment): void;
  parentId?: string;
  onCancel?(): void;
}) {
  const reply = Boolean(parentId);
  const [kind, setKind] = useState<CommentKind>("comment");
  const [body, setBody] = useState("");
  // The moment it's about: taken when they start writing, changeable.
  const [t, setT] = useState<number | null>(null);
  const [timed, setTimed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  function stamp() {
    const now = getTime();
    setT(now === null ? null : Math.floor(now));
    setTimed(true);
  }

  async function post() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setProblem("");
    try {
      const { comment } = await callApi<{ comment: LectureComment }>(`/api/masterclass/${code}/comments`, "POST", {
        body,
        ...(reply ? { parentId } : { kind, t: timed ? t : null }),
      });
      onPosted(comment);
      setBody("");
      setT(null);
      setTimed(true);
      onCancel?.();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void post();
      }}
      className={`rounded-2xl bg-white/[.05] p-3 transition focus-within:bg-white/[.08] ${reply ? "mt-2" : "mt-4"}`}
    >
      {!reply && (
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Kind" className="flex gap-1 rounded-full bg-black/25 p-0.5 text-xs">
            {(
              [
                ["comment", "Comment", MessageCircle],
                ["doubt", "Doubt", CircleHelp],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={kind === id}
                onClick={() => setKind(id)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${kind === id ? "bg-[var(--tier)] text-[var(--tier-ink)]" : "text-white/70 hover:text-white"}`}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>
          {timed && t !== null ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[rgb(var(--tier-rgb)/.18)] py-0.5 pl-2.5 pr-1 text-xs font-semibold text-[var(--tier-light)]">
              <Clock3 size={12} /> At {clock(t)}
              <button type="button" onClick={stamp} className="rounded-full px-1.5 py-0.5 font-normal text-white/70 hover:bg-white/10 hover:text-white" aria-label="Use the video's time now">
                now
              </button>
              <button type="button" onClick={() => setTimed(false)} className="rounded-full p-0.5 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Post without a time">
                <X size={12} />
              </button>
            </span>
          ) : (
            <button type="button" onClick={stamp} className="inline-flex items-center gap-1 rounded-full bg-white/[.06] px-2.5 py-0.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white">
              <Clock3 size={12} /> Add the video&apos;s time
            </button>
          )}
        </div>
      )}
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value.slice(0, COMMENT_MAX))}
        onFocus={() => {
          if (!reply && timed && t === null) stamp();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void post();
          }
        }}
        rows={reply ? 2 : 3}
        aria-label={reply ? "Your reply" : kind === "doubt" ? "Your doubt" : "Your comment"}
        placeholder={reply ? "Write a reply…" : kind === "doubt" ? "What's unclear at this moment? Ask it here." : "Say something about this moment of the lecture…"}
        className="block w-full resize-none bg-transparent text-sm leading-6 text-white outline-none [field-sizing:content] placeholder:text-white/55"
      />
      {problem && <p className="mt-1 text-xs text-red-200">{problem}</p>}
      <div className="mt-2 flex items-center justify-end gap-2">
        {body.length > COMMENT_MAX - 200 && <span className="mr-auto text-xs text-white/55">{COMMENT_MAX - body.length} left</span>}
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-full px-3 py-1.5 text-xs font-semibold text-white/70 transition hover:bg-white/10 hover:text-white">
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={!body.trim() || busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--tier)] px-4 py-1.5 text-xs font-bold text-[var(--tier-ink)] transition hover:brightness-110 disabled:opacity-40"
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
          {reply ? "Reply" : kind === "doubt" ? "Ask" : "Post"}
        </button>
      </div>
    </form>
  );
}

function Thread({
  code,
  thread,
  team,
  now,
  seek,
  change,
}: {
  code: string;
  thread: CommentThread;
  team: boolean;
  now: number;
  seek(seconds: number): void;
  change(update: (list: LectureComment[]) => LectureComment[]): void;
}) {
  const [replying, setReplying] = useState(false);
  const near = thread.t !== null && Math.abs(thread.t - now) <= NEAR_SECONDS;
  return (
    <li className={`rounded-2xl p-3 transition ${near ? "bg-[rgb(var(--tier-rgb)/.10)]" : "bg-white/[.035]"}`}>
      <Item comment={thread} team={team} seek={seek} change={change} onReply={() => setReplying(!replying)} />
      {(thread.replies.length > 0 || replying) && (
        <div className="ml-6 mt-2 space-y-2 sm:ml-11">
          {thread.replies.map((reply) => (
            <div key={reply.id} className="rounded-xl bg-white/[.03] p-2.5">
              <Item comment={reply} team={team} seek={seek} change={change} />
            </div>
          ))}
          {replying && (
            <Composer
              code={code}
              parentId={thread.id}
              getTime={() => null}
              onPosted={(comment) => change((list) => [...list, comment])}
              onCancel={() => setReplying(false)}
            />
          )}
        </div>
      )}
    </li>
  );
}

function Item({
  comment,
  team,
  seek,
  change,
  onReply,
}: {
  comment: LectureComment;
  team: boolean;
  seek(seconds: number): void;
  change(update: (list: LectureComment[]) => LectureComment[]): void;
  onReply?(): void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const canManage = comment.mine || team;

  async function act(run: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await run();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const resolve = () =>
    act(async () => {
      const { resolved } = await callApi<{ resolved: boolean }>(`/api/masterclass/comments/${comment.id}`, "PATCH", { resolved: !comment.resolved });
      change((list) => list.map((item) => (item.id === comment.id ? { ...item, resolved } : item)));
    });
  const remove = () => {
    if (!window.confirm(comment.parentId ? "Delete this reply?" : "Delete this comment and its replies?")) return;
    void act(async () => {
      await callApi(`/api/masterclass/comments/${comment.id}`, "DELETE");
      change((list) => list.filter((item) => item.id !== comment.id && item.parentId !== comment.id));
    });
  };
  const report = () => {
    if (!window.confirm("Report this to the QuantumLearn team as unkind, spam or off-topic?")) return;
    void act(async () => {
      await callApi(`/api/masterclass/comments/${comment.id}/report`, "POST");
      change((list) => list.map((item) => (item.id === comment.id ? { ...item, reported: true } : item)));
    });
  };

  const link = "inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-40";

  return (
    <article aria-label={`${comment.kind === "doubt" ? "Doubt" : "Comment"} by ${comment.name}`} data-comment={comment.id} className="flex gap-3">
      <span
        aria-hidden="true"
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${comment.team ? "bg-[var(--tier)] text-[var(--tier-ink)]" : "bg-white/10 text-white/85"}`}
      >
        {initials(comment.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="font-semibold text-white">{comment.mine ? "You" : comment.name}</span>
          {comment.team && <span className="rounded-full bg-[var(--tier)] px-1.5 py-px text-[10px] font-bold uppercase tracking-wider text-[var(--tier-ink)]">Team</span>}
          {comment.t !== null && (
            <button
              type="button"
              onClick={() => seek(comment.t ?? 0)}
              className="rounded-full bg-[rgb(var(--tier-rgb)/.18)] px-2 py-0.5 font-mono font-semibold tabular-nums text-[var(--tier-light)] transition hover:bg-[var(--tier)] hover:text-[var(--tier-ink)]"
              aria-label={`Play from ${clock(comment.t)}`}
            >
              {clock(comment.t)}
            </button>
          )}
          {comment.kind === "doubt" &&
            (comment.resolved ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-200"><CheckCircle2 size={11} /> Answered</span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-200"><CircleHelp size={11} /> Doubt</span>
            ))}
          {comment.hidden && <span className="rounded-full bg-red-500/15 px-2 py-0.5 font-semibold text-red-200">Hidden from learners</span>}
          <span className="text-white/45">{timeAgo(comment.createdAt)}</span>
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-white/90">{comment.body}</p>
        <div className="-ml-2 mt-1 flex flex-wrap items-center gap-0.5">
          {onReply && (
            <button type="button" onClick={onReply} className={link}>
              <Reply size={13} /> Reply
            </button>
          )}
          {comment.kind === "doubt" && canManage && (
            <button type="button" onClick={() => void resolve()} disabled={busy} className={link}>
              <CheckCircle2 size={13} /> {comment.resolved ? "Mark not answered" : "Mark answered"}
            </button>
          )}
          {canManage && (
            <button type="button" onClick={remove} disabled={busy} className={link}>
              <Trash2 size={13} /> Delete
            </button>
          )}
          {!comment.mine && (
            <button type="button" onClick={report} disabled={busy || comment.reported} className={link}>
              <Flag size={13} /> {comment.reported ? "Reported" : "Report"}
            </button>
          )}
        </div>
        {problem && <p className="mt-1 text-xs text-red-200">{problem}</p>}
      </div>
    </article>
  );
}
