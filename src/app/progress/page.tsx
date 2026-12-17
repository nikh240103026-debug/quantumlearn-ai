"use client";

import Link from "next/link";

import { card, Empty, PlainPage, Problem } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";
import type { ProgressReport, TopicScore } from "@/lib/progress-report";

export default function ProgressPage() {
  const { data, problem } = useApi<ProgressReport>("/api/progress/report");
  const empty = data && !data.weak.length && !data.improving.length && !data.strong.length;

  return (
    <PlainPage title="Your topics" intro="Based on your lesson quizzes, practice and last five tests. Topics with fewer than three answers aren't shown.">
      <Problem>{problem}</Problem>
      {!data && !problem && <p className="text-sm text-white/65">Loading…</p>}
      {empty && <Empty>Answer a lesson quiz or some practice questions to see your topics.</Empty>}
      {data && (
        <>
          <Topics title="Study these next" rows={data.weak} bar="bg-red-400" action="Study" />
          <Topics title="Getting there" rows={data.improving} bar="bg-amber-300" action="Improve" />
          <Topics title="Strong" rows={data.strong} bar="bg-emerald-400" action="Review" />
          {(data.practiseNext ?? []).length > 0 && (
            <section className={card}>
              <h2 className="text-lg font-semibold">Lessons done, practice next</h2>
              <p className="mt-1 text-sm text-white/65">You finished the lessons for these topics. Practise them to complete each topic.</p>
              <ul className="mt-4 space-y-2">
                {(data.practiseNext ?? []).map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="flex items-center justify-between gap-4 rounded-xl bg-white/[.04] px-4 py-3 text-sm transition hover:bg-white/[.09]">
                      <span>{item.title}</span>
                      <span className="tabular-nums text-white/65">{item.percent}%</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.untested.length > 0 && (
            <section className={card}>
              <h2 className="text-lg font-semibold">Finished but not checked</h2>
              <p className="mt-1 text-sm text-white/65">You completed these lessons without taking their quiz.</p>
              <ul className="mt-4 space-y-2">
                {data.untested.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="block rounded-xl bg-white/[.04] px-4 py-3 text-sm transition hover:bg-white/[.09]">{item.title}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </PlainPage>
  );
}

function Topics({ title, rows, bar, action }: { title: string; rows: TopicScore[]; bar: string; action: string }) {
  if (!rows.length) return null;
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="mt-4 space-y-4">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-sm">{row.title}</p>
              <p className="text-xs text-white/65">{row.source} · {row.correct} of {row.total} right</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={`${row.title} score`} aria-valuenow={row.percent} aria-valuemin={0} aria-valuemax={100}>
                <div className={`h-full rounded-full ${bar}`} style={{ width: `${row.percent}%` }} />
              </div>
            </div>
            <span className="w-12 text-right text-sm tabular-nums">{row.percent}%</span>
            <Link href={row.href} aria-label={`${action} ${row.title}`} className="rounded-lg bg-white/[.07] px-4 py-2 text-sm text-white/85 transition hover:bg-white/[.14]">{action}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
