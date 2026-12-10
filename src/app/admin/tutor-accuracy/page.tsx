"use client";

import { useRef, useState } from "react";

import { AdminPage } from "@/components/admin/AdminUI";
import { card, Empty, primary, Problem, secondary } from "@/components/ui/Plain";
import { callApi, useApi } from "@/components/ui/useApi";

type Data = {
  questions: number;
  runs: { id: string; model: string; date: string; correct: number; total: number }[];
  wrong: { id: string; question: string; expected: string; reply: string }[];
};
type Step = { next: number | null; done: number; total: number };

export default function TutorAccuracyPage() {
  const [version, setVersion] = useState(0);
  const { data, problem } = useApi<Data>(`/api/admin/tutor-accuracy?v=${version}`);
  const [progress, setProgress] = useState("");
  const [failure, setFailure] = useState("");
  const [running, setRunning] = useState(false);
  const stop = useRef(false);

  async function start() {
    setRunning(true);
    setFailure("");
    stop.current = false;
    const runId = crypto.randomUUID();
    let offset: number | null = 0;
    try {
      while (offset !== null && !stop.current) {
        const step: Step = await callApi<Step>("/api/admin/tutor-accuracy", "POST", { runId, offset });
        setProgress(`${step.done} of ${step.total} asked`);
        offset = step.next;
      }
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The check stopped.");
    } finally {
      setRunning(false);
      setVersion((value) => value + 1);
    }
  }

  return (
    <AdminPage title="Tutor accuracy" description="Asks the AI tutor questions with known answers. It measures multiple-choice accuracy, not how well the tutor explains.">
      <div className="space-y-6">
        <Problem>{failure || problem}</Problem>
        <section className={card}>
          <p className="text-sm text-white/75">A full check sends {data?.questions ?? "all"} questions to Gemini and uses your API quota. Keep this page open.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" className={primary} disabled={running} onClick={() => void start()}>{running ? "Running…" : "Run check"}</button>
            {running && <button type="button" className={secondary} onClick={() => { stop.current = true; }}>Stop</button>}
            <span role="status" className="text-sm text-white/75">{progress}</span>
          </div>
        </section>
        {data?.runs.length === 0 && <Empty>No checks yet.</Empty>}
        {data?.runs.map((run) => (
          <div key={run.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
            <span className="text-sm text-white/75">{new Date(run.date).toLocaleString()} · {run.model}{run.total < data.questions && " · partial"}</span>
            <span className="text-lg font-semibold text-white">{Math.round((run.correct / run.total) * 100)}% <span className="text-sm font-normal text-white/65">({run.correct} of {run.total})</span></span>
          </div>
        ))}
        {data && data.wrong.length > 0 && (
          <section className={card}>
            <h2 className="text-sm font-semibold text-white">Wrong in the newest check</h2>
            <p className="mt-1 text-xs text-white/65">Read these: sometimes the question, not the tutor, needs fixing.</p>
            <ul className="mt-4 space-y-2">
              {data.wrong.map((item) => (
                <li key={item.id} className="rounded-xl bg-white/[.04] p-4 text-sm text-white/80">
                  <details>
                    <summary className="cursor-pointer">{item.question}</summary>
                    <p className="mt-3 text-emerald-200">Expected: {item.expected}</p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-white/75">{item.reply}</p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AdminPage>
  );
}
