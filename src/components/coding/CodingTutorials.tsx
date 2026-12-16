"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock3, Flag, Play, RotateCcw, Square } from "lucide-react";
import { codingTutorials, tutorialFrameworks, type TutorialFramework } from "@/lib/coding-tutorials";
import { getFinishedTutorials, markTutorialFinished } from "@/lib/coding-storage";
import { runPython, type RunResult } from "@/lib/coding-run";
import { useRunnerStatus } from "@/lib/use-runner-status";
import CodeEditor from "./CodeEditor";
import { OutputConsole } from "./OutputConsole";
import { CodingShell, Kbd, useCodingAccount, useModKey } from "./CodingShell";

const frameworkMeta: Record<TutorialFramework, { description: string; path: string; dot: string }> = {
  Qiskit: { description: "IBM's SDK. Circuits, transpiling and the Aer simulator.", path: "/coding/tutorials", dot: "bg-sky-400" },
  Cirq: { description: "Google's library for building and simulating circuits.", path: "/coding/tutorials/cirq", dot: "bg-amber-300" },
  PennyLane: {
    description: "Xanadu's framework for quantum machine learning.",
    path: "/coding/tutorials/pennylane",
    dot: "bg-emerald-400",
  },
};

export default function CodingTutorials({
  initialFramework = "Qiskit",
}: {
  // The /coding/tutorials/cirq and /pennylane pages pass their own
  // framework; they used to always open on Qiskit.
  initialFramework?: TutorialFramework;
} = {}) {
  return (
    <CodingShell fill>
      <TutorialWorkspace initialFramework={initialFramework} />
    </CodingShell>
  );
}

function TutorialWorkspace({ initialFramework }: { initialFramework: TutorialFramework }) {
  const account = useCodingAccount();
  const mod = useModKey();

  const [framework, setFramework] = useState<TutorialFramework>(initialFramework);
  const initialTutorial = codingTutorials.find((item) => item.framework === initialFramework) ?? codingTutorials[0];
  const [selectedTutorial, setSelectedTutorial] = useState(initialTutorial.id);
  const [stepIndex, setStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [finished, setFinished] = useState<string[]>([]);
  // Edits are kept per step, so going back doesn't lose them.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const runner = useRunnerStatus();
  const [result, setResult] = useState<RunResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const visibleTutorials = useMemo(
    () => codingTutorials.filter((tutorial) => tutorial.framework === framework),
    [framework],
  );

  const tutorial = codingTutorials.find((item) => item.id === selectedTutorial) ?? visibleTutorials[0];
  const step = tutorial.steps[stepIndex];
  const stepKey = `${tutorial.id}:${stepIndex}`;
  const code = edits[stepKey] ?? step.code;
  const isLastStep = stepIndex === tutorial.steps.length - 1;
  const nextTutorial = visibleTutorials[visibleTutorials.indexOf(tutorial) + 1];

  useEffect(() => {
    if (account !== "loading") setFinished(getFinishedTutorials());
  }, [account]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Leaving a step drops its run; the result of an old run is ignored.
  function clearRun() {
    const pending = abortRef.current;
    abortRef.current = null;
    pending?.abort();
    setRunning(false);
    setResult(null);
  }

  function selectFramework(nextFramework: TutorialFramework) {
    const firstTutorial = codingTutorials.find((item) => item.framework === nextFramework);
    if (!firstTutorial) return;

    setFramework(nextFramework);
    setSelectedTutorial(firstTutorial.id);
    setStepIndex(0);
    setCompleted(false);
    clearRun();
    // Keep the address in step with the framework without reloading.
    window.history.replaceState(null, "", frameworkMeta[nextFramework].path);
  }

  function selectTutorial(id: string) {
    if (!codingTutorials.some((item) => item.id === id)) return;
    setSelectedTutorial(id);
    setStepIndex(0);
    setCompleted(false);
    clearRun();
  }

  function goToStep(index: number) {
    if (index < 0 || index >= tutorial.steps.length) return;
    setStepIndex(index);
    setCompleted(false);
    clearRun();
  }

  function goNext() {
    if (!isLastStep) {
      goToStep(stepIndex + 1);
      return;
    }
    setCompleted(true);
    setFinished(markTutorialFinished(tutorial.id));
  }

  function resetStep() {
    setEdits((current) => {
      const next = { ...current };
      delete next[stepKey];
      return next;
    });
    clearRun();
  }

  const run = useCallback(async () => {
    if (running) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setResult(null);
    const next = await runPython(code, controller.signal);
    if (abortRef.current !== controller) return;
    abortRef.current = null;
    setRunning(false);
    setResult(next);
  }, [code, running]);

  return (
    <div className="mx-auto flex w-full max-w-[1680px] min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row">
      {/* Lessons */}
      <aside className="flex shrink-0 flex-col overflow-hidden rounded-2xl bg-[#0a0f1b] lg:w-[290px]">
        <div className="p-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1" role="tablist" aria-label="Framework">
            {tutorialFrameworks.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={framework === item}
                onClick={() => selectFramework(item)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12.5px] font-medium transition ${
                  framework === item ? "bg-white/[.1] text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${frameworkMeta[item].dot}`} />
                {item}
              </button>
            ))}
          </div>
          <p className="px-1 pt-3 text-[12.5px] leading-5 text-slate-400">{frameworkMeta[framework].description}</p>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2 pt-0">
          {visibleTutorials.map((item, index) => {
            const active = item.id === tutorial.id;
            const done = finished.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTutorial(item.id)}
                aria-current={active ? "true" : undefined}
                className={`mb-1 flex w-full items-start gap-3 rounded-xl p-3 text-left transition ${
                  active ? "bg-indigo-400/[.12]" : "hover:bg-white/[.04]"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[11.5px] font-semibold ${
                    done ? "bg-emerald-400/15 text-emerald-300" : active ? "qc-brand text-white" : "bg-white/[.05] text-slate-400"
                  }`}
                >
                  {done ? <Check size={14} strokeWidth={2.5} /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block text-[13.5px] font-medium ${active ? "text-white" : "text-slate-200"}`}>
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-[11.5px] text-slate-500">
                    {item.level} · {item.duration} · {item.steps.length} steps
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="hidden px-5 pb-4 text-[11.5px] text-slate-500 lg:block">
          {visibleTutorials.filter((item) => finished.includes(item.id)).length} of {visibleTutorials.length} finished in{" "}
          {framework}
        </p>
      </aside>

      {/* Lesson */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:overflow-y-auto">
        <section className="shrink-0 rounded-2xl bg-[#0a0f1b] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[12px] text-slate-500">
                <span className={`h-1.5 w-1.5 rounded-full ${frameworkMeta[tutorial.framework].dot}`} />
                {tutorial.framework} · {tutorial.level}
                <Clock3 size={12} className="ml-1" />
                {tutorial.duration}
              </p>
              <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">{tutorial.title}</h1>
              <p className="mt-1 max-w-3xl text-[14px] leading-6 text-slate-400">{tutorial.description}</p>
            </div>
          </div>

          {/* Step track */}
          <ol className="mt-4 flex gap-1.5" aria-label="Steps">
            {tutorial.steps.map((item, index) => (
              <li key={item.title} className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => goToStep(index)}
                  aria-current={index === stepIndex ? "step" : undefined}
                  title={item.title}
                  className="group block w-full text-left"
                >
                  <span
                    className={`block h-1.5 rounded-full transition ${
                      index < stepIndex || (completed && index === stepIndex)
                        ? "bg-indigo-300/60"
                        : index === stepIndex
                          ? "qc-brand"
                          : "bg-white/[.08] group-hover:bg-white/[.15]"
                    }`}
                  />
                  <span
                    className={`mt-2 hidden truncate text-[11.5px] sm:block ${
                      index === stepIndex ? "text-slate-200" : "text-slate-500"
                    }`}
                  >
                    {index + 1}. {item.title}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {/* Guide */}
          <section className="flex flex-col rounded-2xl bg-[#0a0f1b] p-5">
            <p className="text-[12px] text-slate-500">
              Step {stepIndex + 1} of {tutorial.steps.length}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">{step.title}</h2>
            <p className="mt-3 text-[14.5px] leading-7 text-slate-300">{step.explanation}</p>

            <div className="mt-5 rounded-xl bg-indigo-400/[.07] p-4">
              <p className="flex items-center gap-2 text-[12.5px] font-semibold text-indigo-200">
                <Flag size={13} />
                Checkpoint
              </p>
              <p className="mt-1.5 text-[13.5px] leading-6 text-slate-300">{step.checkpoint}</p>
            </div>

            <div className="mt-3 rounded-xl bg-black/25 p-4">
              <p className="text-[12.5px] font-medium text-slate-400">Expected result</p>
              <pre className="mt-1.5 whitespace-pre-wrap font-mono text-[12.5px] leading-6 text-slate-300">
                {step.expectedOutput}
              </pre>
            </div>

            {completed && (
              <div className="qc-toast mt-5 rounded-xl bg-emerald-400/[.08] p-4">
                <p className="flex items-center gap-2 text-[14px] font-semibold text-emerald-200">
                  <Check size={16} />
                  Lesson finished
                </p>
                <p className="mt-1 text-[13px] text-slate-300">
                  {nextTutorial ? `Up next: ${nextTutorial.title}.` : `That's every ${framework} lesson for now.`}
                </p>
                {nextTutorial && (
                  <button
                    type="button"
                    onClick={() => selectTutorial(nextTutorial.id)}
                    className="qc-run mt-3 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold text-white"
                  >
                    Start next lesson
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            )}

            <div className="mt-auto flex items-center justify-between gap-2 pt-6">
              <button
                type="button"
                onClick={() => goToStep(stepIndex - 1)}
                disabled={stepIndex === 0}
                className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-slate-300 transition hover:bg-white/[.06] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ArrowLeft size={14} />
                Previous
              </button>
              {!completed && (
                <button
                  type="button"
                  onClick={goNext}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold text-white transition ${
                    isLastStep ? "qc-run" : "bg-white/[.09] hover:bg-white/[.14]"
                  }`}
                >
                  {isLastStep ? "Finish lesson" : "Next step"}
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          </section>

          {/* Try it */}
          <section className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl bg-[#060a13]">
            <div className="flex shrink-0 items-center gap-2 bg-[#0a0f1b] px-3 py-2">
              <span className="flex items-center gap-2 rounded-lg bg-[#060a13] px-3 py-1.5 text-[13px] text-slate-200">
                <span className="font-mono text-[10.5px] font-semibold text-sky-300">PY</span>
                lesson.py
              </span>
              {edits[stepKey] !== undefined && edits[stepKey] !== step.code && (
                <span className="text-[11.5px] text-slate-500">edited</span>
              )}
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetStep}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-slate-400 transition hover:bg-white/[.06] hover:text-white"
                >
                  <RotateCcw size={14} />
                  <span className="hidden sm:inline">Reset</span>
                </button>
                {running ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-white/[.1] px-4 text-[13px] font-semibold text-white transition hover:bg-white/[.16]"
                  >
                    <Square size={12} fill="currentColor" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void run()}
                    disabled={runner.paused}
                    title={runner.paused ? "Running code is paused right now" : undefined}
                    className="qc-run inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg pl-3.5 pr-2.5 text-[13px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale"
                  >
                    <Play size={13} fill="currentColor" />
                    Run
                    <span className="hidden rounded bg-black/20 px-1.5 py-0.5 font-mono sm:inline text-[10.5px] text-white/85">{mod}↵</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative flex min-h-[260px] flex-1 flex-col">
              <CodeEditor
                key={stepKey}
                value={code}
                onChange={(value) => setEdits((current) => ({ ...current, [stepKey]: value }))}
                onRun={() => void run()}
                label={`Code for step ${stepIndex + 1}: ${step.title}`}
              />
            </div>

            <OutputConsole
              running={running}
              result={result}
              onClear={() => setResult(null)}
              className="h-[220px] shrink-0"
              empty={
                <span>
                  Change the code if you like, then press <Kbd>{mod}</Kbd> <Kbd>Enter</Kbd> and compare with the expected
                  result.
                </span>
              }
            />
          </section>
        </div>
      </div>
    </div>
  );
}
