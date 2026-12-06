"use client";

import { useState } from "react";

import { card, Empty, input, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Board = {
  isAdmin: boolean;
  mine: { nickname: string; blocked: boolean } | null;
  rows: { nickname: string; points: number; me: boolean; userId?: string }[];
};

export default function LeaderboardPage() {
  const { data, problem, busy, change } = useApi<Board>("/api/leaderboard");
  const [nickname, setNickname] = useState("");

  return (
    <PlainPage title="This week" intro="Points since Monday: 10 for a lesson, 5 for each right quiz answer and 30 for a passed assessment.">
      <Problem>{problem}</Problem>
      {!data && !problem && <p className="text-sm text-white/65">Loading…</p>}
      {data && (
        <>
          {data.rows.length === 0 ? (
            <Empty>Nobody has points yet this week.</Empty>
          ) : (
            <ol className="space-y-2">
              {data.rows.map((row, index) => (
                <li key={row.nickname} className={`flex items-center gap-4 rounded-xl px-5 py-3.5 ${row.me ? "bg-blue-600/30" : "bg-white/[.04]"}`}>
                  <span className="w-8 tabular-nums text-white/70">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{row.nickname}{row.me && " (you)"}</span>
                  <span className="tabular-nums">{row.points}</span>
                  {data.isAdmin && !row.me && (
                    <button type="button" className={secondary} disabled={busy} onClick={() => window.confirm(`Remove ${row.nickname}?`) && void change(`/api/leaderboard?user=${row.userId}`, "DELETE")}>Remove</button>
                  )}
                </li>
              ))}
            </ol>
          )}

          <section className={card}>
            {data.mine?.blocked ? (
              <p className="text-sm text-white/75">A moderator removed you from the leaderboard.</p>
            ) : (
              <>
                <h2 className="text-sm font-semibold">{data.mine ? `You appear as ${data.mine.nickname}` : "Take part"}</h2>
                <p className="mt-1 text-sm leading-6 text-white/70">It&apos;s optional. Other learners see your nickname and points, so don&apos;t use your real name.</p>
                <form
                  className="mt-4 flex flex-col gap-3 sm:flex-row"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (await change("/api/leaderboard", "POST", { nickname })) setNickname("");
                  }}
                >
                  <input aria-label="Nickname" className={input} value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Nickname" minLength={3} maxLength={20} required />
                  <button className={primary} disabled={busy}>{data.mine ? "Rename" : "Join"}</button>
                </form>
                {data.mine && <button type="button" className={`${secondary} mt-3`} disabled={busy} onClick={() => void change("/api/leaderboard", "DELETE")}>Leave the leaderboard</button>}
              </>
            )}
          </section>
        </>
      )}
    </PlainPage>
  );
}
