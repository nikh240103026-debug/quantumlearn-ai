"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";

import { LiveClasses, type LiveSession } from "@/components/learning/LiveClasses";
import { card, Empty, input, primary, Problem, secondary } from "@/components/ui/Plain";
import { useApi } from "@/components/ui/useApi";

type Classes = {
  canTeach: boolean;
  teaching: { id: string; name: string; join_code: string }[];
  joined: {
    id: string;
    name: string;
    teacher: string;
    sessions: LiveSession[];
    assignments: { id: string; title: string; href: string; due_on: string | null; done: boolean }[];
  }[];
};

export function ClassesClient() {
  const { data, problem, busy, change } = useApi<Classes>("/api/classes");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  if (!data) return problem ? <Problem>{problem}</Problem> : <p className="text-sm text-white/60">Loading…</p>;

  return (
    <>
      <Problem>{problem}</Problem>

      <form
        className={card}
        onSubmit={async (event) => {
          event.preventDefault();
          if (await change("/api/classes", "POST", { code })) setCode("");
        }}
      >
        <label className="text-sm font-semibold" htmlFor="class-code">Join a class</label>
        <p className="mt-1 text-xs text-white/60">Your teacher will see your name and your progress on assigned work, and the live classes you join.</p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input id="class-code" className={input} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Class code" maxLength={20} required />
          <button className={primary} disabled={busy}>Join</button>
        </div>
      </form>

      {data.joined.map((group) => (
        <section key={group.id} className={card}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{group.name}</h2>
              <p className="mt-1 text-xs text-white/60">{group.teacher}</p>
            </div>
            <button
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() => window.confirm("Leave this class?") && void change(`/api/classes/${group.id}`, "DELETE")}
            >
              Leave
            </button>
          </div>
          {group.assignments.length === 0 ? (
            <p className="mt-4 text-sm text-white/60">Nothing assigned yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {group.assignments.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="flex items-center gap-3 rounded-xl bg-white/[.04] px-4 py-3 text-sm transition hover:bg-white/[.09]">
                    {item.done ? (
                      <CheckCircle2 size={17} className="shrink-0 text-emerald-300" aria-label="Done" />
                    ) : (
                      <Circle size={17} className="shrink-0 text-white/40" aria-label="Not done" />
                    )}
                    <span className="min-w-0 flex-1">{item.title}</span>
                    {item.due_on && <span className="text-xs text-white/60">Due {item.due_on}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <LiveClasses sessions={group.sessions} />
        </section>
      ))}

      {data.canTeach && (
        <section className={card}>
          <h2 className="text-lg font-semibold">Classes you teach</h2>
          <ul className="mt-4 space-y-2">
            {data.teaching.map((group) => (
              <li key={group.id}>
                <Link href={`/classes/${group.id}`} className="flex flex-wrap justify-between gap-2 rounded-xl bg-white/[.04] px-4 py-3 text-sm transition hover:bg-white/[.09]">
                  <span>{group.name}</span>
                  <span className="font-mono text-white/60">{group.join_code}</span>
                </Link>
              </li>
            ))}
          </ul>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await change("/api/classes", "POST", { name })) setName("");
            }}
          >
            <input aria-label="New class name" className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="New class name" maxLength={100} required />
            <button className={primary} disabled={busy}>Create</button>
          </form>
        </section>
      )}

      {!data.canTeach && data.joined.length === 0 && <Empty>You haven&apos;t joined a class yet.</Empty>}

      {!data.canTeach && (
        <section className={`${card} flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <h2 className="text-lg font-semibold">Do you teach?</h2>
            <p className="mt-1 text-sm text-white/65">Ask for teacher access to create classes, assign work and see who has finished it.</p>
          </div>
          <Link href="/teachers#request" className={secondary}>Get teacher access</Link>
        </section>
      )}
    </>
  );
}
