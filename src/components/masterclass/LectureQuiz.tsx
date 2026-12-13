"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, XCircle } from "lucide-react";

import { callApi } from "@/components/ui/useApi";

type Question = { id: string; question: string; options: { id: string; text: string }[] };
type Graded = {
  score: number;
  total: number;
  passed: boolean;
  needed: number;
  results: { id: string; right: boolean; correct?: string; explanation?: string }[];
};

/** Graded on the server. Answers are shown only after a pass. */
export function LectureQuiz({ code, questions, passedBefore, best }: { code: string; questions: Question[]; passedBefore: boolean; best: number | null }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<Graded | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit() {
    setBusy(true);
    setProblem("");
    try {
      setGraded(await callApi<Graded>(`/api/masterclass/${code}/quiz`, "POST", { answers }));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const passed = passedBefore || graded?.passed;

  return (
    <section aria-labelledby="quiz" className="rounded-2xl bg-gradient-to-br from-[rgb(var(--tier-rgb)/.09)] via-white/[.03] to-white/[.03] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="quiz" className="flex items-center gap-2 text-lg font-semibold"><ClipboardCheck size={19} className="text-[var(--tier)]" /> Lecture quiz</h2>
        <p className={`rounded-full px-3 py-1 text-xs font-semibold ${passed ? "bg-emerald-500/15 text-emerald-200" : "bg-white/[.06] text-white/70"}`}>
          {passed ? "Passed" : best !== null ? `Best so far ${best} of ${questions.length}` : `Pass with ${Math.ceil((questions.length * 4) / 5)} of ${questions.length}`}
        </p>
      </div>

      <div className="mt-6 space-y-7">
        {questions.map((item, index) => {
          const result = graded?.results.find((r) => r.id === item.id);
          return (
            <fieldset key={item.id} disabled={Boolean(graded)}>
              <legend className="text-sm font-semibold leading-6">{index + 1}. {item.question}</legend>
              <div className="mt-3 grid gap-2">
                {item.options.map((option) => {
                  const picked = answers[item.id] === option.id;
                  const shade = result?.correct
                    ? option.id === result.correct
                      ? "bg-emerald-500/20"
                      : picked
                        ? "bg-red-500/20"
                        : "bg-white/[.04]"
                    : picked
                      ? result
                        ? result.right
                          ? "bg-emerald-500/20"
                          : "bg-red-500/20"
                        : "bg-[rgb(var(--tier-rgb)/.25)]"
                      : "bg-white/[.04] hover:bg-white/[.08]";
                  return (
                    <label key={option.id} className={`cursor-pointer rounded-xl px-4 py-3 text-sm leading-6 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--tier)] ${shade}`}>
                      <input type="radio" name={item.id} className="sr-only" checked={picked} onChange={() => setAnswers((all) => ({ ...all, [item.id]: option.id }))} />
                      {option.text}
                    </label>
                  );
                })}
              </div>
              {result && (
                <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-white/80">
                  {result.right ? <CheckCircle2 size={17} className="mt-1 shrink-0 text-emerald-300" aria-label="Right" /> : <XCircle size={17} className="mt-1 shrink-0 text-red-300" aria-label="Wrong" />}
                  <span>{result.explanation ?? (result.right ? "Right." : "Not right. Watch this part of the lecture again.")}</span>
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        {graded ? (
          <>
            <p role="status" className="text-sm font-semibold">
              {graded.score} of {graded.total} right · {graded.passed ? "passed" : `${graded.needed} needed to pass`}
            </p>
            {!graded.passed && (
              <button type="button" className="rounded-full bg-white/[.08] px-5 py-2.5 text-sm font-semibold transition hover:bg-white/[.14]" onClick={() => { setGraded(null); setAnswers({}); }}>
                Try again
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            className="rounded-full bg-gradient-to-r from-[var(--tier-light)] to-[var(--tier)] px-5 py-2.5 text-sm font-semibold text-[var(--tier-ink)] transition hover:brightness-110 disabled:opacity-50"
            disabled={busy || questions.some((item) => !answers[item.id])}
            onClick={() => void submit()}
          >
            {busy ? "Checking…" : "Check answers"}
          </button>
        )}
      </div>
      {problem && <p role="alert" className="mt-3 text-sm text-red-300">{problem}</p>}
    </section>
  );
}
