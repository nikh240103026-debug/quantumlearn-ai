"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { RunnerPausedNotice, StartingNotice } from "@/components/ui/StartingNotice";
import { RUNNER_PAUSED_MESSAGE } from "@/lib/coding-engine";
import { recheckRunner, useRunnerStatus } from "@/lib/use-runner-status";
import { setAssistantHandoff } from "@/lib/coding-storage";
import CodeEditor from "./CodeEditor";
import { CodingShell, Kbd, SignInNotice, useModKey } from "./CodingShell";

type Difficulty = "Beginner" | "Intermediate" | "Advanced";

interface Challenge {
  id: string;
  title: string;
  description: string;
  difficulty: Difficulty;
  points: number;
  topic: string;
  starterCode: string;
  hint: string;
  expected: string;
}

interface GradeResponse {
  success: boolean;
  passed?: boolean;
  challengeId?: string;
  points?: number;
  maxPoints?: number;
  feedback?: string;
  output?: string;
  error?: string;
  executionTime?: number;
  /** True when nothing ran: the answer was not checked. */
  unavailable?: boolean;
}

type Verdict =
  | { kind: "idle" }
  | { kind: "passed"; feedback: string; points: number; time: number }
  | { kind: "failed"; feedback: string; error?: string; time: number }
  // The runner could not run anything. Not an attempt: nothing is marked.
  | { kind: "paused"; message: string }
  | { kind: "problem"; message: string; signedOut?: boolean };

// Grading and answers live in /api/coding/challenges/submit; the page
// only needs the starter code and the brief.
const challenges: Challenge[] = [
  {
    id: "create-qubit",
    title: "Create a qubit",
    description: "Create a quantum circuit containing exactly one qubit and print the circuit.",
    difficulty: "Beginner",
    points: 10,
    topic: "Quantum circuit",
    starterCode: `from qiskit import QuantumCircuit

# Create a circuit with one qubit
qc = QuantumCircuit(___)

print(qc)`,
    hint: "QuantumCircuit(1) creates a circuit with one qubit.",
    expected: "Circuit created with exactly 1 qubit.",
  },
  {
    id: "apply-x",
    title: "Apply a Pauli-X gate",
    description: "Create one qubit and apply an X gate to change its computational basis state.",
    difficulty: "Beginner",
    points: 15,
    topic: "Quantum gates",
    starterCode: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)

# Apply an X gate to qubit 0
qc.___(0)

print(qc)`,
    hint: "The Qiskit method for the Pauli-X gate is x().",
    expected: "Pauli-X gate applied to qubit 0.",
  },
  {
    id: "superposition",
    title: "Create superposition",
    description: "Use a Hadamard gate to place qubit 0 into an equal superposition.",
    difficulty: "Beginner",
    points: 20,
    topic: "Superposition",
    starterCode: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1)

# Apply a Hadamard gate
qc.___(0)

print(qc)`,
    hint: "The Hadamard gate is represented by h() in Qiskit.",
    expected: "Hadamard gate applied to qubit 0.",
  },
  {
    id: "bell-state",
    title: "Build a Bell state",
    description: "Create two qubits, apply H to qubit 0, then entangle the qubits using CNOT.",
    difficulty: "Intermediate",
    points: 30,
    topic: "Entanglement",
    starterCode: `from qiskit import QuantumCircuit

qc = QuantumCircuit(2)

# Create superposition
qc.h(0)

# Entangle q0 and q1
qc.___(0, 1)

print(qc)`,
    hint: "CNOT is represented by cx(control, target).",
    expected: "Bell-state circuit created successfully.",
  },
  {
    id: "measurement",
    title: "Measure a qubit",
    description: "Create one qubit and one classical bit, apply H, and measure the qubit.",
    difficulty: "Intermediate",
    points: 35,
    topic: "Measurement",
    starterCode: `from qiskit import QuantumCircuit

qc = QuantumCircuit(1, 1)

qc.h(0)

# Measure q0 into classical bit 0
qc.___(0, 0)

print(qc)`,
    hint: "Qiskit's measurement method is measure(qubit, classical_bit).",
    expected: "Measurement operation added successfully.",
  },
];

const MAX_POINTS = challenges.reduce((total, challenge) => total + challenge.points, 0);

const difficultyTone: Record<Difficulty, string> = {
  Beginner: "bg-emerald-400/10 text-emerald-300",
  Intermediate: "bg-amber-400/10 text-amber-300",
  Advanced: "bg-rose-400/10 text-rose-300",
};

type Filter = "All" | Difficulty;

export default function CodingChallenges() {
  return (
    <CodingShell fill>
      <ChallengeWorkspace />
    </CodingShell>
  );
}

function ChallengeWorkspace() {
  const router = useRouter();
  const mod = useModKey();

  const [selectedId, setSelectedId] = useState(challenges[0].id);
  // Each challenge keeps its own code while you switch between them.
  const [codeById, setCodeById] = useState<Record<string, string>>({});
  const [completed, setCompleted] = useState<string[]>([]);
  const [scoreMap, setScoreMap] = useState<Record<string, number>>({});
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [filter, setFilter] = useState<Filter>("All");
  const [showHint, setShowHint] = useState(false);
  const [checking, setChecking] = useState(false);
  const runner = useRunnerStatus();
  const [verdict, setVerdict] = useState<Verdict>({ kind: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(() => challenges.find((challenge) => challenge.id === selectedId)!, [selectedId]);
  const selectedIndex = challenges.indexOf(selected);
  const code = codeById[selected.id] ?? selected.starterCode;
  const nextChallenge = challenges[selectedIndex + 1];

  const filteredChallenges = useMemo(
    () => (filter === "All" ? challenges : challenges.filter((challenge) => challenge.difficulty === filter)),
    [filter],
  );

  const totalPoints = challenges.reduce((total, challenge) => total + (scoreMap[challenge.id] ?? 0), 0);

  /* --------------------------------------------------------- saved progress */

  useEffect(() => {
    async function loadProgress() {
      try {
        const response = await fetch("/api/activity?limit=100&type=coding_challenge_completed", {
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();
        const activities = Array.isArray(data.activities) ? data.activities : [];
        const nextCompleted: string[] = [];
        const nextScores: Record<string, number> = {};

        for (const activity of activities) {
          if (activity.activity_type !== "coding_challenge_completed") continue;

          const metadata = activity.metadata;
          if (!metadata || typeof metadata !== "object") continue;

          const challengeId = (metadata as Record<string, unknown>).challenge_id;
          const points = Number((metadata as Record<string, unknown>).points ?? 0);

          if (typeof challengeId !== "string") continue;

          if (!nextCompleted.includes(challengeId)) nextCompleted.push(challengeId);

          nextScores[challengeId] = Math.max(nextScores[challengeId] ?? 0, Number.isFinite(points) ? points : 0);
        }

        // Merge with anything completed while this was loading, instead
        // of overwriting it.
        setCompleted((current) => Array.from(new Set([...current, ...nextCompleted])));

        setScoreMap((current) => {
          const merged = { ...nextScores };
          for (const [id, points] of Object.entries(current)) {
            merged[id] = Math.max(merged[id] ?? 0, points);
          }
          return merged;
        });
      } catch (error) {
        console.error("Failed to load coding progress:", error);
      } finally {
        setLoadingProgress(false);
      }
    }

    void loadProgress();
  }, []);

  /* ---------------------------------------------------------------- actions */

  function setCode(value: string) {
    setCodeById((current) => ({ ...current, [selected.id]: value }));
  }

  function selectChallenge(challenge: Challenge) {
    if (checking) return;
    setSelectedId(challenge.id);
    setVerdict({ kind: "idle" });
    setShowHint(false);
  }

  function resetCode() {
    setCodeById((current) => {
      const next = { ...current };
      delete next[selected.id];
      return next;
    });
    setVerdict({ kind: "idle" });
    setShowHint(false);
  }

  const runChallenge = useCallback(async () => {
    if (checking) return;

    setChecking(true);
    setVerdict({ kind: "idle" });

    try {
      const response = await fetch("/api/coding/challenges/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: selected.id, code }),
      });

      const data = (await response.json().catch(() => ({}))) as GradeResponse;

      if (response.status === 401) {
        setVerdict({ kind: "problem", message: data.error ?? "Sign in to check your answer.", signedOut: true });
        return;
      }

      // The runner is off, starting or busy: the answer was never checked,
      // so it is not marked right or wrong.
      if (data.unavailable === true || response.status >= 500) {
        recheckRunner();
        setVerdict({ kind: "paused", message: data.error ?? RUNNER_PAUSED_MESSAGE });
        return;
      }

      if (!response.ok && !data.success) {
        throw new Error(data.error ?? "Unable to grade challenge.");
      }

      if (data.passed === true) {
        const points = data.points ?? selected.points;

        setVerdict({
          kind: "passed",
          feedback: data.feedback ?? selected.expected,
          points,
          time: data.executionTime ?? 0,
        });

        setScoreMap((current) => ({
          ...current,
          [selected.id]: Math.max(current[selected.id] ?? 0, points),
        }));

        setCompleted((current) => (current.includes(selected.id) ? current : [...current, selected.id]));
        return;
      }

      setVerdict({
        kind: "failed",
        feedback: data.feedback ?? "Your solution does not satisfy all challenge requirements.",
        error: data.error,
        time: data.executionTime ?? 0,
      });
    } catch (error) {
      console.error("Challenge grading error:", error);
      // A dropped connection is not a wrong answer either.
      setVerdict(
        error instanceof TypeError
          ? { kind: "paused", message: "We couldn't reach the server. Your code is still here; check your connection and try again." }
          : { kind: "problem", message: error instanceof Error ? error.message : "Unexpected grading error." },
      );
    } finally {
      setChecking(false);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
  }, [checking, code, selected]);

  function askAssistant() {
    const problem =
      verdict.kind === "failed" ? `\n\nThe checker said: ${verdict.feedback}${verdict.error ? `\n${verdict.error}` : ""}` : "";
    setAssistantHandoff({
      code,
      question: `I'm working on the challenge "${selected.title}": ${selected.description}${problem}\n\nGive me a hint without writing the full answer.`,
    });
    router.push("/coding/assistant");
  }

  /* ----------------------------------------------------------------- render */

  const progress = completed.length / challenges.length;

  return (
    <div className="mx-auto flex w-full max-w-[1680px] min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row">
      {/* Challenge list */}
      <aside className="flex shrink-0 flex-col overflow-hidden rounded-2xl bg-[#0a0f1b] lg:w-[300px]">
        <div className="flex items-center gap-4 p-4">
          <ProgressRing value={progress} />
          <div className="min-w-0">
            <p className="text-[13px] text-slate-400">
              {loadingProgress ? "Loading your progress…" : `${completed.length} of ${challenges.length} solved`}
            </p>
            <p className="mt-0.5 text-xl font-semibold tracking-tight text-white">
              {totalPoints}
              <span className="text-sm font-normal text-slate-500"> / {MAX_POINTS} pts</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 px-3 pb-2" role="tablist" aria-label="Difficulty">
          {(["All", "Beginner", "Intermediate", "Advanced"] as const).map((item) => {
            const count =
              item === "All" ? challenges.length : challenges.filter((challenge) => challenge.difficulty === item).length;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filter === item}
                onClick={() => setFilter(item)}
                className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition ${
                  filter === item ? "bg-white/[.1] text-white" : "text-slate-400 hover:bg-white/[.05] hover:text-slate-200"
                }`}
              >
                {item}
                <span className="ml-1 text-slate-500">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="max-h-[40vh] min-h-0 flex-1 overflow-y-auto p-2 lg:max-h-none">
          {filteredChallenges.length === 0 && (
            <p className="px-3 py-8 text-center text-[13px] leading-6 text-slate-500">
              No {filter.toLowerCase()} challenges yet.
              <br />
              New ones are on the way.
            </p>
          )}

          {filteredChallenges.map((challenge) => {
            const active = challenge.id === selectedId;
            const done = completed.includes(challenge.id);
            const number = challenges.indexOf(challenge) + 1;
            return (
              <button
                key={challenge.id}
                type="button"
                onClick={() => selectChallenge(challenge)}
                aria-current={active ? "true" : undefined}
                className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left transition ${
                  active ? "bg-indigo-400/[.12]" : "hover:bg-white/[.04]"
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[12px] font-semibold ${
                    done ? "bg-emerald-400/15 text-emerald-300" : active ? "qc-brand text-white" : "bg-white/[.05] text-slate-400"
                  }`}
                >
                  {done ? <Check size={15} strokeWidth={2.5} /> : String(number).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[13.5px] font-medium ${active ? "text-white" : "text-slate-200"}`}>
                    {challenge.title}
                  </span>
                  <span className="mt-1 flex items-center gap-2 text-[11.5px]">
                    <span className={`rounded px-1.5 py-px ${difficultyTone[challenge.difficulty]}`}>
                      {challenge.difficulty}
                    </span>
                    <span className="text-slate-500">
                      {done ? `${scoreMap[challenge.id] ?? challenge.points} pts earned` : `${challenge.points} pts`}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Workspace */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        {/* Brief */}
        <section className="shrink-0 rounded-2xl bg-[#0a0f1b] p-5">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-slate-500">
            <Target size={13} className="text-indigo-300" />
            Challenge {selectedIndex + 1} · {selected.topic}
            <span className={`ml-1 rounded px-1.5 py-px ${difficultyTone[selected.difficulty]}`}>{selected.difficulty}</span>
            <span className="rounded bg-white/[.06] px-1.5 py-px text-slate-300">+{selected.points} pts</span>
            {completed.includes(selected.id) && (
              <span className="flex items-center gap-1 rounded bg-emerald-400/10 px-1.5 py-px text-emerald-300">
                <Check size={11} /> Solved
              </span>
            )}
          </div>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">{selected.title}</h1>
          <p className="mt-1.5 max-w-3xl text-[14px] leading-6 text-slate-300">{selected.description}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHint((value) => !value)}
              aria-expanded={showHint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-300/[.08] px-3 py-1.5 text-[12.5px] font-medium text-amber-200 transition hover:bg-amber-300/[.14]"
            >
              <Lightbulb size={13} />
              {showHint ? "Hide hint" : "Need a nudge?"}
              <ChevronDown size={13} className={`transition ${showHint ? "rotate-180" : ""}`} />
            </button>
            <button
              type="button"
              onClick={askAssistant}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-slate-400 transition hover:bg-white/[.05] hover:text-slate-200"
            >
              <Sparkles size={13} />
              Ask the assistant for a hint
            </button>
          </div>
          {showHint && (
            <p className="qc-toast mt-3 max-w-3xl rounded-xl bg-amber-300/[.06] px-4 py-3 text-[13.5px] leading-6 text-amber-100/90">
              {selected.hint}
            </p>
          )}
        </section>

        {/* Editor */}
        <section className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-2xl bg-[#060a13]">
          <div className="flex shrink-0 items-center gap-2 bg-[#0a0f1b] px-3 py-2">
            <span className="flex items-center gap-2 rounded-lg bg-[#060a13] px-3 py-1.5 text-[13px] text-slate-200">
              <span className="font-mono text-[10.5px] font-semibold text-sky-300">PY</span>
              solution.py
            </span>
            <span className="hidden text-[12px] text-slate-500 md:inline">
              Fill in the <code className="text-amber-200">___</code> blanks
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={resetCode}
                disabled={checking}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-slate-400 transition hover:bg-white/[.06] hover:text-white disabled:opacity-40"
              >
                <RotateCcw size={14} />
                Reset
              </button>
              <button
                type="button"
                onClick={() => void runChallenge()}
                disabled={checking || runner.paused}
                title={runner.paused ? "Checking answers is paused right now" : undefined}
                className={`qc-run inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg pl-3.5 pr-2.5 text-[13px] font-semibold text-white shadow-[0_8px_24px_-10px_rgba(124,58,237,.8)] ${
                  runner.paused ? "disabled:cursor-not-allowed disabled:opacity-40 disabled:grayscale" : "disabled:cursor-wait disabled:opacity-70"
                }`}
              >
                {checking ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
                {checking ? "Checking" : "Check answer"}
                <span className="hidden rounded bg-black/20 px-1.5 py-0.5 font-mono sm:inline text-[10.5px] font-medium text-white/85">
                  {mod}↵
                </span>
              </button>
            </div>
          </div>

          <div className="relative flex min-h-[260px] flex-1 flex-col">
            <CodeEditor
              key={selected.id}
              value={code}
              onChange={setCode}
              onRun={() => void runChallenge()}
              readOnly={checking}
              label={`Your solution for ${selected.title}`}
            />
          </div>

          {/* Result */}
          <div ref={resultRef} className="relative shrink-0 bg-[#070b14] px-4 py-3" aria-live="polite">
            {checking && <span aria-hidden="true" className="qc-running-line absolute inset-x-0 top-0 h-[2px]" />}
            <StartingNotice running={checking} />
            <Result
              verdict={verdict}
              checking={checking}
              paused={runner.paused}
              mod={mod}
              onNext={nextChallenge ? () => selectChallenge(nextChallenge) : undefined}
              onHint={() => setShowHint(true)}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function Result({
  verdict,
  checking,
  paused,
  mod,
  onNext,
  onHint,
}: {
  verdict: Verdict;
  checking: boolean;
  paused: boolean;
  mod: string;
  onNext?: () => void;
  onHint: () => void;
}) {
  if (checking) {
    return (
      <p className="flex items-center gap-2 py-2 text-[13px] text-slate-400">
        <Loader2 size={14} className="animate-spin text-indigo-300" />
        Running the automated checks…
      </p>
    );
  }

  if (verdict.kind === "paused") {
    return <RunnerPausedNotice message={`${verdict.message} This did not count as an attempt.`} />;
  }

  if (verdict.kind === "idle") {
    if (paused) {
      return <RunnerPausedNotice message="Checking answers is paused right now. Your code is still here; try again later." />;
    }

    return (
      <p className="py-2 text-[13px] text-slate-500">
        When you&apos;re ready, press <Kbd>{mod}</Kbd> <Kbd>Enter</Kbd> or Check answer. Your code runs on the simulator and
        is checked automatically.
      </p>
    );
  }

  if (verdict.kind === "problem") {
    return verdict.signedOut ? (
      <SignInNotice what="check answers and earn points" />
    ) : (
      <p className="rounded-xl bg-red-500/[.08] px-4 py-3 text-[13px] text-red-200">
        We couldn&apos;t check this one: {verdict.message}
      </p>
    );
  }

  if (verdict.kind === "passed") {
    return (
      <div className="qc-toast flex flex-wrap items-center gap-4 rounded-xl bg-emerald-400/[.07] p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
          <Trophy size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-white">
            Solved. <span className="text-emerald-300">+{verdict.points} points</span>
          </p>
          <p className="mt-0.5 text-[13px] text-slate-300">
            {verdict.feedback}
            {verdict.time > 0 && <span className="text-slate-500"> · {verdict.time} ms</span>}
          </p>
        </div>
        {onNext ? (
          <button
            type="button"
            onClick={onNext}
            className="qc-run inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold text-white"
          >
            Next challenge
            <ArrowRight size={14} />
          </button>
        ) : (
          <p className="text-[13px] text-emerald-200/80">That was the last one. Nicely done.</p>
        )}
      </div>
    );
  }

  return (
    <div className="qc-toast rounded-xl bg-red-500/[.07] p-4">
      <p className="text-[14px] font-semibold text-red-100">Not quite yet.</p>
      <p className="mt-1 text-[13px] leading-6 text-slate-300">{verdict.feedback}</p>
      {verdict.error && (
        <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-black/25 px-3 py-2 font-mono text-[12px] leading-5 text-red-200">
          {verdict.error}
        </pre>
      )}
      <p className="mt-2 text-[12.5px] text-slate-500">
        {verdict.time > 0 && `${verdict.time} ms · `}
        <button type="button" onClick={onHint} className="text-amber-200 underline-offset-4 hover:underline">
          Show the hint
        </button>{" "}
        and try again.
      </p>
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="qc-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="55%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <circle cx="28" cy="28" r={radius} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="5" />
      <circle
        cx="28"
        cy="28"
        r={radius}
        fill="none"
        stroke="url(#qc-ring)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - value)}
        transform="rotate(-90 28 28)"
        style={{ transition: "stroke-dashoffset .8s cubic-bezier(.22,1,.36,1)" }}
      />
      <text x="28" y="32" textAnchor="middle" className="fill-white font-sans text-[12px] font-semibold">
        {Math.round(value * 100)}%
      </text>
    </svg>
  );
}
