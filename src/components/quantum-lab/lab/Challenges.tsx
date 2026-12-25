"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle, Lightbulb, Target, X } from "lucide-react";

import type { CircuitDocument } from "@/lib/quantum/types";
import {
  CHALLENGES,
  CHALLENGE_MODULES,
  checkChallenge,
  type Challenge,
  type ChallengeResult,
} from "@/lib/quantum/challenges";

const LOCAL_KEY = "quantumlearn.lab.challenges.v1";

export type ChallengeProgress = Record<string, { completed: boolean; attempts: number; usedSolution: boolean }>;

function readLocal(): ChallengeProgress {
  try {
    return JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? "{}") as ChallengeProgress;
  } catch {
    return {};
  }
}

function writeLocal(progress: ChallengeProgress) {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(progress));
  } catch {
    // Not critical.
  }
}

/** Challenge progress: account when signed in (and the table exists), browser otherwise. */
export function useChallengeProgress() {
  const [progress, setProgress] = useState<ChallengeProgress>({});
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    const local = readLocal();
    setProgress(local);

    fetch("/api/quantum-lab/challenges")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { progress?: Array<{ challenge_id: string; attempts: number; completed_at: string | null; used_solution: boolean }> } | null) => {
        if (!data?.progress) return;
        const merged = { ...local };
        for (const row of data.progress) {
          const prev = merged[row.challenge_id];
          merged[row.challenge_id] = {
            completed: Boolean(row.completed_at) || Boolean(prev?.completed),
            attempts: Math.max(row.attempts, prev?.attempts ?? 0),
            usedSolution: row.used_solution || Boolean(prev?.usedSolution),
          };
        }
        setProgress(merged);
        writeLocal(merged);
        setSynced(true);
      })
      .catch(() => undefined);
  }, []);

  const record = useCallback((challengeId: string, passed: boolean, gateCount: number, usedSolution: boolean) => {
    setProgress((current) => {
      const prev = current[challengeId];
      const next = {
        ...current,
        [challengeId]: {
          completed: passed || Boolean(prev?.completed),
          attempts: (prev?.attempts ?? 0) + 1,
          usedSolution: usedSolution || Boolean(prev?.usedSolution),
        },
      };
      writeLocal(next);
      return next;
    });

    // Assignment links store nothing on the server; class tasks are recorded when they are checked.
    if (challengeId.startsWith("assignment-") || challengeId.startsWith("class-")) return;

    void fetch("/api/quantum-lab/challenges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, passed, gateCount, usedSolution }),
    }).catch(() => undefined);
  }, []);

  return { progress, record, synced };
}

export function ChallengeBrowser({
  open,
  onClose,
  onStart,
  progress,
  synced,
  onCreateAssignment,
}: {
  open: boolean;
  onClose: () => void;
  onStart: (challenge: Challenge) => void;
  progress: ChallengeProgress;
  synced: boolean;
  onCreateAssignment?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const done = CHALLENGES.filter((c) => progress[c.id]?.completed).length;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Lab challenges">
      <div className="flex max-h-full w-full max-w-4xl flex-col bg-[#0a1220] sm:max-h-[86vh]">
        <div className="flex items-center justify-between gap-3 bg-[#0f1a2b] px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Practice</p>
            <h2 className="text-lg font-semibold text-white">Lab challenges</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">{done} of {CHALLENGES.length} solved · checked automatically</p>
            {onCreateAssignment && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateAssignment();
                }}
                className="mt-2 bg-blue-600/20 px-3 py-1.5 text-[11px] font-semibold text-blue-100 hover:bg-blue-600/30"
              >
                Teachers: turn the current circuit into an assignment
              </button>
            )}
            {!synced && (
              <p className="mt-1 text-[11px] text-amber-200/90">
                Progress is saved in this browser only. Sign in to keep it on your account and across devices.
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white" aria-label="Close challenges">
            <X size={18} />
          </button>
        </div>
        <div className="h-1 bg-white/5">
          <div className="h-full bg-emerald-500" style={{ width: `${(done / CHALLENGES.length) * 100}%` }} />
        </div>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {CHALLENGE_MODULES.map((module) => (
            <div key={module}>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{module}</p>
              <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
                {CHALLENGES.filter((c) => c.module === module).map((c) => {
                  const state = progress[c.id];
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onStart(c);
                        onClose();
                      }}
                      className="flex items-start gap-3 bg-[#0f1a2b] p-3 text-left transition hover:bg-[#13213a]"
                    >
                      {state?.completed ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" /> : <Circle size={16} className="mt-0.5 shrink-0 text-slate-600" />}
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white">{c.title}</span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-slate-400">{c.goal}</span>
                        <span className="mt-1 block text-[10px] uppercase tracking-wider text-slate-500">
                          {c.level} · {c.qubits} qubit{c.qubits > 1 ? "s" : ""}
                          {state?.usedSolution ? " · solution viewed" : ""}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ActiveChallenge({
  challenge,
  doc,
  onExit,
  onShowSolution,
  onRecord,
  onNext,
  onCheck,
  className,
}: {
  challenge: Challenge;
  doc: CircuitDocument;
  onExit: () => void;
  onShowSolution: () => void;
  onRecord: (passed: boolean, gateCount: number, usedSolution: boolean) => void;
  onNext: (() => void) | null;
  /** A task from a class: checked and recorded by the server. */
  onCheck?: (doc: CircuitDocument) => Promise<ChallengeResult & { explanation?: string }>;
  className?: string;
}) {
  const [checking, setChecking] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [result, setResult] = useState<ChallengeResult | null>(null);
  const [hints, setHints] = useState(0);
  const [usedSolution, setUsedSolution] = useState(false);

  useEffect(() => {
    setResult(null);
    setHints(0);
    setUsedSolution(false);
    setExplanation("");
  }, [challenge.id]);

  const gateCount = useMemo(
    () => doc.ops.filter((op) => !op.id.startsWith("locked-") && op.gate !== "M" && op.gate !== "BARRIER").length,
    [doc.ops],
  );

  async function check() {
    let outcome: ChallengeResult;
    if (onCheck) {
      setChecking(true);
      try {
        const answer = await onCheck(doc);
        setExplanation(answer.explanation ?? "");
        outcome = answer;
      } catch (error) {
        setResult({ passed: false, score: 0, message: "", problems: [error instanceof Error ? error.message : "Couldn't check your circuit. Please try again."] });
        return;
      } finally {
        setChecking(false);
      }
    } else {
      outcome = checkChallenge(challenge, doc);
    }
    setResult(outcome);
    onRecord(outcome.passed, gateCount, usedSolution);
  }

  return (
    <div className="bg-[#0f1a2b] p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300">
            <Target size={12} /> {className ? `Class task · ${className}` : `Challenge · ${challenge.module}`}
          </p>
          <h3 className="mt-1 text-base font-semibold text-white">{challenge.title}</h3>
        </div>
        <button type="button" onClick={onExit} className="p-1 text-slate-400 hover:text-white" aria-label="Leave challenge">
          <X size={16} />
        </button>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-200">{challenge.goal}</p>

      <div className="mt-3 flex flex-wrap gap-1.5 text-[10px]">
        {challenge.allowed && <span className="bg-white/5 px-1.5 py-0.5 text-slate-300">Gates: {challenge.allowed.join(", ")}</span>}
        {challenge.maxGates !== undefined && (
          <span className={`px-1.5 py-0.5 ${gateCount > challenge.maxGates ? "bg-red-500/20 text-red-200" : "bg-white/5 text-slate-300"}`}>
            {gateCount} / {challenge.maxGates} gates
          </span>
        )}
        {challenge.lockStart && <span className="bg-amber-500/15 px-1.5 py-0.5 text-amber-200">Locked gates are given</span>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => void check()} disabled={checking} className="bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60">
          {checking ? "Checking…" : "Check my circuit"}
        </button>
        {hints < challenge.hints.length && (
          <button type="button" onClick={() => setHints(hints + 1)} className="flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
            <Lightbulb size={13} /> Hint {hints + 1}/{challenge.hints.length}
          </button>
        )}
        {(!onCheck || challenge.solution.length > 0) && (
          <button
            type="button"
            onClick={() => {
              setUsedSolution(true);
              onShowSolution();
            }}
            className="bg-[#13213a] px-3 py-2 text-xs text-slate-400 hover:bg-[#1a2c4c]"
          >
            Show solution
          </button>
        )}
      </div>

      {hints > 0 && (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-[11px] leading-4 text-amber-100/90">
          {challenge.hints.slice(0, hints).map((hint) => <li key={hint}>{hint}</li>)}
        </ol>
      )}

      {result && (
        <div className={`mt-4 p-3 ${result.passed ? "bg-emerald-500/15" : "bg-red-500/10"}`} role="status">
          <p className={`text-xs font-semibold ${result.passed ? "text-emerald-200" : "text-red-200"}`}>
            {result.passed ? "Solved" : "Not yet"}
          </p>
          {result.message && <p className="mt-1 font-mono text-[11px] text-slate-300">{result.message}</p>}
          {result.problems.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-300">
              {result.problems.map((problem) => <li key={problem}>{problem}</li>)}
            </ul>
          )}
          {result.passed && (
            <>
              <p className="mt-2 text-[11px] leading-4 text-emerald-100/90">{explanation || challenge.explanation}</p>
              {onCheck && <p className="mt-2 text-[11px] font-semibold text-emerald-200">Your teacher can see you&apos;ve solved this.</p>}
              {onNext && (
                <button type="button" onClick={onNext} className="mt-3 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
                  Next challenge →
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
