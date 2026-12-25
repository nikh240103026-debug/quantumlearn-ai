"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { X } from "lucide-react";

import { card, Empty, input, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { callApi, useApi } from "@/components/ui/useApi";

import { LiveClassPlanner } from "./LiveClassPlanner";

type ClassDetail = {
  id: string;
  name: string;
  join_code: string;
  assignments: { id: string; title: string; due_on: string | null }[];
  learners: { id: string; name: string; done: string[] }[];
  lessons: { id: string; title: string }[];
};

type Tests = { data: { id: string; title: string }[] };

export default function ClassPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const url = `/api/classes/${id}`;
  const { data, problem, busy, change } = useApi<ClassDetail>(url);
  const tests = useApi<Tests>("/api/assessment");
  const [choice, setChoice] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [labLink, setLabLink] = useState("");
  const [labDueOn, setLabDueOn] = useState("");
  const [deleteProblem, setDeleteProblem] = useState("");

  if (!data) {
    return (
      <PlainPage title="Class">
        {problem ? <Problem>{problem}</Problem> : <p className="text-sm text-white/60">Loading…</p>}
      </PlainPage>
    );
  }

  async function remove() {
    if (!window.confirm("Delete this class and its assignments? Learners keep their progress.")) return;
    try {
      await callApi(url, "DELETE");
      router.push("/classes");
    } catch (error) {
      setDeleteProblem(error instanceof Error ? error.message : "Unable to delete the class.");
    }
  }

  return (
    <PlainPage
      title={data.name}
      intro={<>Learners join with the code <strong className="font-mono text-white">{data.join_code}</strong> on the Classes page.</>}
    >
      <Problem>{problem || deleteProblem}</Problem>

      <section className={card}>
        <h2 className="text-lg font-semibold">Assignments</h2>
        <ul className="mt-4 space-y-2">
          {data.assignments.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-xl bg-white/[.04] px-4 py-3 text-sm">
              <span className="min-w-0 flex-1">{item.title}</span>
              {item.due_on && <span className="text-xs text-white/60">Due {item.due_on}</span>}
              <button type="button" aria-label={`Remove ${item.title}`} disabled={busy} className="rounded-md p-1 text-white/60 hover:bg-white/10" onClick={() => void change(`${url}?assignment=${item.id}`, "DELETE")}>
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={async (event) => {
            event.preventDefault();
            const [kind, refId] = choice.split("|");
            if (await change(url, "POST", { kind, refId, dueOn })) {
              setChoice("");
              setDueOn("");
            }
          }}
        >
          <select aria-label="Work to assign" className={input} value={choice} onChange={(e) => setChoice(e.target.value)} required>
            <option value="">Choose a lesson or assessment</option>
            {data.lessons.map((lesson) => <option key={lesson.id} value={`lesson|${lesson.id}`}>Lesson: {lesson.title}</option>)}
            {tests.data?.data.map((test) => <option key={test.id} value={`assessment|${test.id}`}>{test.title}</option>)}
          </select>
          <input type="date" aria-label="Due date (optional)" className={`${input}`} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
          <button className={primary} disabled={busy}>Assign</button>
        </form>

        <h3 className="mt-8 text-sm font-semibold">Quantum Lab task</h3>
        <p className="mt-1 text-xs leading-5 text-white/60">
          Build the answer in the <Link href="/quantum-lab" className="font-semibold text-blue-300 hover:text-blue-200">Quantum Lab</Link>, then choose
          Challenges → “Teachers: turn the current circuit into an assignment”. Add it to this class there, or paste its link here.
          Each learner&apos;s circuit is checked automatically.
        </p>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto]"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await change(url, "POST", { kind: "lab", link: labLink, dueOn: labDueOn })) {
              setLabLink("");
              setLabDueOn("");
            }
          }}
        >
          <input aria-label="Assignment link from the Quantum Lab" className={input} value={labLink} onChange={(e) => setLabLink(e.target.value)} placeholder="Assignment link from the Lab" required />
          <input type="date" aria-label="Lab task due date (optional)" className={input} value={labDueOn} onChange={(e) => setLabDueOn(e.target.value)} />
          <button className={primary} disabled={busy}>Add task</button>
        </form>
      </section>

      <LiveClassPlanner classId={id} learners={data.learners} />

      <section className={card}>
        <h2 className="text-lg font-semibold">Learners</h2>
        {data.learners.length === 0 ? (
          <div className="mt-4"><Empty>Nobody has joined yet.</Empty></div>
        ) : (
          <ul className="mt-4 space-y-2">
            {data.learners.map((learner) => (
              <li key={learner.id} className="rounded-xl bg-white/[.04] px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span>{learner.name}</span>
                  <span className="flex items-center gap-3 text-xs text-white/60">
                    {learner.done.length}/{data.assignments.length} done
                    <button type="button" aria-label={`Remove ${learner.name}`} disabled={busy} className="rounded-md p-1 hover:bg-white/10" onClick={() => window.confirm(`Remove ${learner.name}?`) && void change(`${url}?learner=${learner.id}`, "DELETE")}>
                      <X size={15} />
                    </button>
                  </span>
                </div>
                {data.assignments.some((item) => !learner.done.includes(item.id)) && (
                  <p className="mt-1 text-xs text-white/60">
                    To do: {data.assignments.filter((item) => !learner.done.includes(item.id)).map((item) => item.title).join(", ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/classes" className={secondary}>All classes</Link>
        <button type="button" className={secondary} onClick={() => void remove()}>Delete class</button>
      </div>
    </PlainPage>
  );
}
