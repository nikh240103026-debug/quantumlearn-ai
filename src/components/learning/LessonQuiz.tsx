"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type Question = { id: string; question: string; options: { id: string; text: string }[] };
type Result = { id: string; question: string; correct: string; correctText: string; explanation: string; right: boolean };

const button = "rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50";
const quiet = "rounded-lg bg-[#f5f5f3] px-5 py-2.5 text-sm font-semibold text-[#111318]/80 transition hover:bg-[#e9e9e6] disabled:opacity-50";

export function LessonQuiz({ slug, questions }: { slug: string; questions: Question[] }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<{ results: Result[]; score: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState<"none" | "saved">("none");
  const [problem, setProblem] = useState("");

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const missed = graded?.results.filter((result) => !result.right) ?? [];

  return (
    <section className="mt-12 max-w-5xl rounded-2xl bg-white p-6 sm:p-8">
      <h2 className="text-lg font-bold text-[#111318]">Check your understanding</h2>
      <div className="mt-5 space-y-7">
        {questions.map((item, index) => {
          const result = graded?.results.find((r) => r.id === item.id);
          return (
            <fieldset key={item.id} disabled={Boolean(graded)}>
              <legend className="text-sm font-semibold leading-6 text-[#111318]">{index + 1}. {item.question}</legend>
              <div className="mt-3 grid gap-2">
                {item.options.map((option) => {
                  const picked = answers[item.id] === option.id;
                  const shade = result
                    ? option.id === result.correct
                      ? "bg-emerald-100"
                      : picked
                        ? "bg-red-100"
                        : "bg-[#f5f5f3]"
                    : picked
                      ? "bg-blue-100"
                      : "bg-[#f5f5f3] hover:bg-[#ebebe8]";
                  return (
                    <label key={option.id} className={`cursor-pointer rounded-xl px-4 py-3 text-sm leading-6 text-[#111318] transition has-[:focus-visible]:bg-blue-200 ${shade}`}>
                      <input type="radio" name={item.id} className="sr-only" checked={picked} onChange={() => setAnswers((all) => ({ ...all, [item.id]: option.id }))} />
                      {option.text}
                    </label>
                  );
                })}
              </div>
              {result && (
                <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-[#111318]/80">
                  {result.right ? <CheckCircle2 size={17} className="mt-1 shrink-0 text-emerald-700" aria-label="Right" /> : <XCircle size={17} className="mt-1 shrink-0 text-red-700" aria-label="Wrong" />}
                  <span>{result.explanation}</span>
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-3">
        {graded ? (
          <>
            <p role="status" className="text-sm font-bold text-[#111318]">{graded.score} of {graded.total} right</p>
            <button type="button" className={quiet} onClick={() => { setGraded(null); setAnswers({}); setCards("none"); }}>Try again</button>
            {missed.length > 0 && (
              <button
                type="button"
                className={quiet}
                disabled={busy || cards === "saved"}
                onClick={() => void run(async () => {
                  const { error } = await createSupabaseBrowserClient()
                    .from("flashcards")
                    .insert(missed.map((m) => ({ front: m.question, back: `${m.correctText}. ${m.explanation}` })));
                  if (error) throw new Error("The flashcards couldn't be saved.");
                  setCards("saved");
                })}
              >
                {cards === "saved" ? "Added to flashcards" : "Add missed to flashcards"}
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            className={button}
            disabled={busy || questions.some((item) => !answers[item.id])}
            onClick={() => void run(async () => setGraded(await callApi(`/api/lessons/${encodeURIComponent(slug)}/quiz`, "POST", { answers })))}
          >
            {busy ? "Checking…" : "Check answers"}
          </button>
        )}
      </div>
      {problem && <p role="alert" className="mt-3 text-sm text-red-700">{problem}</p>}
    </section>
  );
}
