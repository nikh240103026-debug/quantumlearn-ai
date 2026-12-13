"use client";

import { useState } from "react";
import Link from "next/link";

import { useAdminFeedback } from "@/components/admin/AdminUI";
import { Empty, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import { clock } from "@/lib/masterclass";
import { timeAgo } from "@/lib/masterclass-comments";

type Row = {
  id: string;
  code: string;
  lecture: string;
  t: number | null;
  kind: "comment" | "doubt";
  reply: boolean;
  body: string;
  name: string;
  team: boolean;
  resolved: boolean;
  hidden: boolean;
  reports: number;
  createdAt: string;
};

const VIEWS = [
  ["reported", "Reported or hidden"],
  ["doubts", "Open doubts"],
  ["recent", "Newest"],
] as const;

const URL = "/api/admin/masterclass/comments";

/** Comments and doubts learners left on lectures: reports to decide, doubts to answer. */
export function MasterclassComments() {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("reported");
  const { data, problem, busy, change } = useApi<{ ready: boolean; comments: Row[] }>(`${URL}?view=${view}`);
  const { confirm } = useAdminFeedback();

  return (
    <section aria-labelledby="admin-comments" className="space-y-3">
      <h2 id="admin-comments" className="text-lg font-semibold">Comments &amp; doubts</h2>
      <p className="text-sm text-white/70">
        Learners comment and ask doubts at a moment of each video. Answer a doubt on the lecture page (as admin or tutor your reply shows
        a Team badge). Three reports hide a comment until you decide here.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Comments to show">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setView(id)} className={view === id ? primary : secondary}>
            {label}
          </button>
        ))}
      </div>
      <Problem>{problem}</Problem>
      {data && !data.ready && <Empty>Run migration 20261203000000_masterclass_comments.sql to open comments.</Empty>}
      {data?.ready && data.comments.length === 0 && <Empty>Nothing here.</Empty>}
      <ul className="space-y-2">
        {data?.comments.map((row) => (
          <li key={row.id} className={`rounded-xl px-4 py-3 text-sm ${row.hidden ? "bg-red-500/[.08]" : "bg-white/[.04]"}`}>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/65">
              <Link href={`/masterclass/${row.code}#mc-comments`} className="font-mono text-blue-300 hover:text-blue-200">{row.code}</Link>
              <span>{row.lecture}</span>
              {row.t !== null && <span className="font-mono">at {clock(row.t)}</span>}
              <span>· {row.reply ? "reply" : row.kind}{row.kind === "doubt" && (row.resolved ? " (answered)" : " (open)")}</span>
              <span>· {row.name}{row.team && " (team)"}</span>
              <span>· {timeAgo(row.createdAt)}</span>
              {row.reports > 0 && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-100">{row.reports} report{row.reports > 1 && "s"}</span>}
              {row.hidden && <span className="rounded-full bg-red-500/20 px-2 py-0.5 font-semibold text-red-100">Hidden</span>}
            </p>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-white/90">{row.body}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={secondary} disabled={busy} onClick={() => void change(URL, "PATCH", { id: row.id, hidden: !row.hidden })}>
                {row.hidden ? "Show again" : "Hide"}
              </button>
              <button
                type="button"
                className={secondary}
                disabled={busy}
                onClick={() => {
                  void confirm({ title: "Delete this comment and its replies for good?", confirmLabel: "Delete", tone: "danger" }).then((ok) => { if (ok) void change(URL, "DELETE", { id: row.id }); });
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
