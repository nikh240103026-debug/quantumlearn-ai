"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, BookOpen, FolderOpen, Minus, Play, Plus, Redo2, Rows3, Target, Undo2, Waves, Eraser, Columns3, CircleHelp } from "lucide-react";

import type { CircuitDocument } from "@/lib/quantum/types";
import { MAX_COLUMNS, MAX_QUBITS, createDocument, flattenCircuit, normalizeGate } from "@/lib/quantum/circuit";
import { noiseIsActive, sampleCounts } from "@/lib/quantum/engine";
import { QUANTUM_BACKENDS } from "@/lib/quantum/backends";
import type { BackendExecutionResult, QuantumBackend } from "@/lib/quantum/backends/types";
import type { QuantumTemplate } from "@/lib/quantum/templates";
import { CHALLENGES, challengeDocument, solutionDocument, type Challenge } from "@/lib/quantum/challenges";
import { StartingNotice } from "@/components/ui/StartingNotice";
import { useRunnerStatus } from "@/lib/use-runner-status";

import { isClipboardPayload, useLab, type ClipboardPayload } from "./lab/useLab";
import { useSimulation } from "./lab/useSimulation";
import { simulateInBackground } from "./lab/simWorkerClient";
import CircuitCanvas from "./lab/CircuitCanvas";
import GatePalette from "./lab/GatePalette";
import Inspector, { ParametersPanel } from "./lab/Inspector";
import TemplateLibrary from "./lab/TemplateLibrary";
import AssignmentBuilder from "./lab/AssignmentBuilder";
import { ASSIGNMENT_HASH, assignmentToChallenge, decodeAssignment } from "@/lib/quantum/assignments";
import { checkClassTask, openClassTask } from "./lab/classTask";
import { getTemplate } from "@/lib/quantum/templates";
import EnginePicker from "./lab/EnginePicker";
import FileMenu from "./lab/FileMenu";
import NoiseSettings from "./lab/NoiseSettings";
import { ActiveChallenge, ChallengeBrowser, useChallengeProgress } from "./lab/Challenges";
import { LimitsDialog, NoticeStrip, PrecautionsCard, useFirstVisit, useOnline } from "./lab/LimitsNotices";
import { labNotices } from "@/lib/quantum/limits";
import ResultsPanel, { type RunResult } from "./lab/panels/ResultsPanel";
import StatePanel from "./lab/panels/StatePanel";
import { EntanglementPanel, StateTab } from "./lab/panels/StateViews";
import BlochPanel from "./lab/panels/BlochPanel";
import UnitaryPanel from "./lab/panels/UnitaryPanel";
import ObservablesPanel from "./lab/panels/ObservablesPanel";
import OptimizePanel from "./lab/panels/OptimizePanel";
import CodePanel from "./lab/panels/CodePanel";
import TutorPanel from "./lab/panels/TutorPanel";
import { EMPTY_CHIP_VIEW, chipTutorContext, type ChipViewState } from "./lab/chipState";
import { circuitSignature } from "@/lib/quantum/chips";
import type { Tool } from "./lab/placement";

// The Real chip tab loads its code (and each chip's map) only when it opens.
const ChipPanel = dynamic(() => import("./lab/panels/ChipPanel"), {
  ssr: false,
  loading: () => <p className="text-xs text-slate-500">Loading the chip view…</p>,
});

const TABS = [
  { id: "results", label: "Outcomes" },
  { id: "state", label: "State" },
  { id: "bloch", label: "Bloch" },
  { id: "entanglement", label: "Entanglement" },
  { id: "chip", label: "Real chip" },
  { id: "observables", label: "Observables" },
  { id: "optimize", label: "Optimize" },
  { id: "unitary", label: "Unitary" },
  { id: "code", label: "Code" },
  { id: "tutor", label: "AI tutor" },
  { id: "issues", label: "Issues" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const SHOTS = [100, 1000, 4096, 10000, 100000];

function logActivity(payload: Record<string, unknown>) {
  void fetch("/api/quantum-lab/activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, sourcePage: "/quantum-lab" }),
    keepalive: true,
  }).catch(() => undefined);
}

export default function QuantumLab() {
  const lab = useLab();
  const { doc } = lab;

  const [tool, setTool] = useState<Tool | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [tab, setTab] = useState<TabId>("results");
  const [message, setMessage] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);
  const [playing, setPlaying] = useState(false);
  const [editingBlock, setEditingBlock] = useState<{ blockId: string; name: string; parent: CircuitDocument } | null>(null);
  const [backend, setBackend] = useState<QuantumBackend>("local");
  const [shots, setShots] = useState(1000);
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<RunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"library" | "files" | "noise" | "challenges" | "limits" | "assignment" | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [classTask, setClassTask] = useState<{ id: string; className: string } | null>(null);
  const { progress, record, synced } = useChallengeProgress();
  const [chipView, setChipView] = useState<ChipViewState>(EMPTY_CHIP_VIEW);

  // Wake the Python engine as the page opens (signed-in only), so a
  // server backend is warm by the time the learner presses Run.
  useRunnerStatus();

  const sim = useSimulation(doc, step);
  const online = useOnline();
  const firstVisit = useFirstVisit();
  const notices = useMemo(() => labNotices({ doc, flat: sim.flat, backend, shots }), [doc, sim.flat, backend, shots]);
  const measuredQubits = useMemo(
    () => [...new Set(doc.ops.filter((op) => op.gate === "M").map((op) => op.qubit))].sort((x, y) => x - y),
    [doc.ops],
  );
  const issues = [...sim.validation.errors, ...sim.validation.warnings];

  // What the AI tutor knows about the last Real chip fit (null before one).
  const chipContext = useMemo(() => {
    if (!chipView.result) return null;
    let signature: string | null = null;
    try {
      signature = circuitSignature(doc.qubits, flattenCircuit(doc.ops, doc.blocks, doc.params));
    } catch {
      // An unbuildable circuit is out of date too.
    }
    return chipTutorContext(chipView, signature);
  }, [chipView, doc.qubits, doc.ops, doc.blocks, doc.params]);

  // Results from a previous run no longer match an edited circuit.
  useEffect(() => {
    setRun(null);
    setRunError(null);
  }, [doc.ops, doc.qubits, doc.blocks, doc.params, doc.noise]);

  useEffect(() => {
    if (step !== null && step >= doc.columns) setStep(null);
  }, [doc.columns, step]);

  useEffect(() => {
    if (!lastAction) return;
    const timer = window.setTimeout(() => setLastAction(null), 3500);
    return () => window.clearTimeout(timer);
  }, [lastAction]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 4200);
    return () => window.clearTimeout(timer);
  }, [message]);

  /* ----------------------------- block editing ---------------------------- */

  const editBlock = (blockId: string) => {
    const block = doc.blocks.find((b) => b.id === blockId);
    if (!block) return;
    setChallenge(null);
    setStep(null);
    setTool(null);
    setEditingBlock({ blockId, name: block.name, parent: doc });
    lab.load(
      createDocument(block.size, block.ops.map((op) => normalizeGate({ ...op })), {
        name: `Block: ${block.name}`,
        blocks: doc.blocks.filter((b) => b.id !== blockId),
        params: doc.params,
      }),
    );
  };

  const finishBlockEdit = (save: boolean) => {
    if (!editingBlock) return;
    const { parent, blockId } = editingBlock;
    if (!save) {
      lab.load(parent);
      setEditingBlock(null);
      return;
    }
    if (doc.ops.some((op) => op.condition)) {
      setMessage("Blocks can't contain classically conditioned gates. Remove the conditions first.");
      return;
    }
    const blocks = parent.blocks.map((b) =>
      b.id === blockId
        ? { id: b.id, name: b.name, size: b.size, ops: doc.ops, description: `Custom gate built from ${doc.ops.length} operation(s).` }
        : b,
    );
    // Blocks created while editing (nested ones) join the parent circuit.
    for (const extra of doc.blocks) if (!blocks.some((b) => b.id === extra.id)) blocks.push(extra);
    lab.load({ ...parent, blocks, params: { ...parent.params, ...doc.params } });
    setEditingBlock(null);
    setLastAction(`Saved block “${editingBlock.name}”. Every use of it is updated.`);
  };

  /* ----------------------------- copy & paste ----------------------------- */

  const copySelection = useCallback(
    (cut = false) => {
      const payload = lab.copyOps(lab.selection);
      if (!payload) return;
      setClipboard(payload);
      try {
        void navigator.clipboard?.writeText(JSON.stringify(payload));
      } catch {
        // The in-page clipboard still works.
      }
      if (cut) lab.removeOps(lab.selection);
      setLastAction(`${cut ? "Cut" : "Copied"} ${payload.ops.length} gate${payload.ops.length > 1 ? "s" : ""}. Ctrl+V pastes, also in another circuit or tab.`);
    },
    [lab],
  );

  const paste = useCallback(async () => {
    let payload = clipboard;
    try {
      const text = await navigator.clipboard?.readText();
      if (text) {
        const parsed = JSON.parse(text);
        if (isClipboardPayload(parsed)) payload = parsed;
      }
    } catch {
      // Clipboard read can be blocked; fall back to the in-page copy.
    }
    if (!payload) {
      setMessage("Nothing to paste yet. Select gates and press Ctrl+C first.");
      return;
    }
    const error = lab.pasteOps(payload, step !== null ? step + 1 : undefined);
    if (error) setMessage(error);
    else setLastAction(`Pasted ${payload.ops.length} gate${payload.ops.length > 1 ? "s" : ""}.`);
  }, [clipboard, lab, step]);

  /* ------------------------------- auto-play ------------------------------ */

  const lastColumn = doc.ops.reduce((max, op) => Math.max(max, op.column), -1);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setStep((current) => {
        const next = current === null ? 0 : current + 1;
        if (next > lastColumn) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [playing, lastColumn]);

  /* -------------------------- keyboard shortcuts -------------------------- */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest("input, textarea, select, [contenteditable=true]") || dialog)) return;

      const mod = event.ctrlKey || event.metaKey;

      if (event.key === "Escape") {
        setTool(null);
        lab.select([]);
      } else if ((event.key === "Delete" || event.key === "Backspace") && lab.selection.length) {
        event.preventDefault();
        lab.removeOps(lab.selection);
      } else if (mod && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault();
        lab.undo();
      } else if (mod && (event.key.toLowerCase() === "y" || (event.key.toLowerCase() === "z" && event.shiftKey))) {
        event.preventDefault();
        lab.redo();
      } else if (mod && event.key.toLowerCase() === "c" && lab.selection.length) {
        event.preventDefault();
        copySelection(false);
      } else if (mod && event.key.toLowerCase() === "x" && lab.selection.length) {
        event.preventDefault();
        copySelection(true);
      } else if (mod && event.key.toLowerCase() === "v") {
        event.preventDefault();
        void paste();
      } else if (event.key === " " && !mod && !target?.closest("button, a, [role=tab]")) {
        event.preventDefault();
        setPlaying((p) => !p);
      } else if (mod && event.key.toLowerCase() === "d" && lab.selection.length) {
        event.preventDefault();
        lab.duplicateOps(lab.selection);
      } else if (mod && event.key.toLowerCase() === "a") {
        event.preventDefault();
        lab.select(doc.ops.filter((op) => !lab.locked.has(op.id)).map((op) => op.id));
      } else if (event.key.startsWith("Arrow") && lab.selection.length) {
        event.preventDefault();
        const [dq, dc] = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key] ?? [0, 0];
        if (!lab.moveOps(lab.selection, dq, dc)) setMessage("Can't move there.");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lab, doc.ops, dialog, copySelection, paste]);

  /* --------------------------------- run --------------------------------- */

  const runCircuit = useCallback(async () => {
    const blocking = notices.find((n) => n.tone === "limit" && (n.id.startsWith("qbraid") || n.id === "density-noise-limit"));
    if (blocking) {
      setMessage(`${blocking.title}. ${blocking.body}`);
      return;
    }
    if (backend !== "local" && !online) {
      setMessage("You're offline. Cloud engines need an internet connection; switch to the QuantumLearn Simulator to keep working.");
      return;
    }
    if (!sim.validation.valid) {
      setTab("issues");
      setMessage("Fix the circuit issues before running.");
      return;
    }

    setRunning(true);
    setRunError(null);
    setRun(null);

    let flat;
    try {
      flat = flattenCircuit(doc.ops, doc.blocks, doc.params);
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "The circuit can't be built.");
      setRunning(false);
      return;
    }

    const noise = noiseIsActive(doc.noise) ? doc.noise : null;
    const started = performance.now();

    try {
      if (backend === "local") {
        // Runs in a background worker, so the page stays responsive.
        const { result, counts: sampled } = await simulateInBackground(doc.qubits, flat, noise, shots, noise?.readout ?? 0);
        const counts = sampled ?? sampleCounts(result.probabilities, doc.qubits, shots, noise?.readout ?? 0);
        setRun({
          backend: "QuantumLearn Simulator",
          shots,
          counts,
          probabilities: result.probabilities,
          noisy: result.noisy,
          approximate: result.approximate,
          executionTimeMs: performance.now() - started,
          note:
            result.mode === "trajectory"
              ? "Noisy run with more than 8 qubits: probabilities come from 256 Monte Carlo trajectories, so they are estimates."
              : undefined,
        });
      } else {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 150_000);
        let response: Response;
        try {
          response = await fetch("/api/quantum-lab/execute", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ backend, qubits: doc.qubits, shots, circuit: flat, noise }),
            signal: controller.signal,
          });
        } catch (error) {
          throw new Error(
            error instanceof DOMException && error.name === "AbortError"
              ? "The cloud engine took too long. Try fewer shots or qubits, or use the QuantumLearn Simulator."
              : "Couldn't reach the cloud engine. Check your internet connection and try again.",
          );
        } finally {
          window.clearTimeout(timer);
        }
        if (response.status === 413) throw new Error("This circuit is too large to send. Reduce the number of operations.");
        if (response.status === 429) throw new Error("Too many runs in a short time. Wait a minute and try again.");
        const data = (await response.json()) as BackendExecutionResult & { error?: string };
        if (response.status === 401)
          throw new Error("Sign in to run circuits on Qiskit, Cirq, PennyLane or qBraid. The QuantumLearn Simulator works without an account.");
        if (!response.ok || !data.success) throw new Error(data.error ?? "The backend couldn't run this circuit.");
        setRun({
          backend: QUANTUM_BACKENDS.find((b) => b.id === backend)?.name ?? backend,
          shots: data.shots ?? shots,
          counts: data.counts,
          probabilities: data.probabilities,
          noisy: Boolean(data.noisy),
          approximate: Boolean(data.approximateProbabilities),
          executionTimeMs: data.executionTimeMs ?? performance.now() - started,
          note: data.approximateProbabilities ? "The backend estimated probabilities from shots for this circuit." : undefined,
          status: data.qbraidStatus,
          jobId: data.jobId,
          device: data.device,
          qasm: data.qasm,
          statevector: data.statevector,
        });
      }
      setTab("results");
      logActivity({
        activityType: "circuit_run",
        qubits: doc.qubits,
        gateCount: sim.metrics?.operations ?? doc.ops.length,
        circuitDepth: sim.metrics?.depth ?? 0,
        shots,
        circuit: doc.ops.slice(0, 200),
        metadata: { backend, noise: Boolean(noise), labVersion: 2 },
      });
    } catch (error) {
      setRunError(error instanceof Error ? error.message : "Run failed.");
    } finally {
      setRunning(false);
    }
  }, [sim.validation.valid, sim.metrics, doc, backend, shots, notices, online]);

  /* ------------------------- templates & challenges ------------------------ */

  const loadTemplate = (template: QuantumTemplate) => {
    setChallenge(null);
    setStep(null);
    lab.load(structuredClone(template.document));
    setMessage(`Loaded “${template.name}”. ${template.observe} (Undo brings back your previous circuit.)`);
    logActivity({
      activityType: "template_loaded",
      qubits: template.qubits,
      gateCount: template.document.ops.length,
      metadata: { template: template.id, labVersion: 2 },
    });
  };

  const startChallenge = (next: Challenge) => {
    const start = challengeDocument(next);
    setChallenge(next);
    setClassTask(null);
    setStep(null);
    setTool(null);
    setRun(null);
    lab.load(
      start,
      start.ops.filter((op) => op.id.startsWith("locked-")).map((op) => op.id),
    );
  };

  const showSolution = () => {
    if (!challenge) return;
    const solution = solutionDocument(challenge);
    const lockedCount = challenge.lockStart ? (challenge.start ?? []).length : 0;
    solution.ops = solution.ops.map((op, index) => (index < lockedCount ? { ...op, id: `locked-${index}` } : op));
    lab.load(
      solution,
      solution.ops.filter((op) => op.id.startsWith("locked-")).map((op) => op.id),
    );
  };

  const nextChallenge = useMemo(() => {
    if (!challenge || classTask) return null;
    const index = CHALLENGES.findIndex((c) => c.id === challenge.id);
    return CHALLENGES[index + 1] ?? null;
  }, [challenge, classTask]);

  /* ------------------- links from lessons and teachers -------------------- */

  const arrivalHandled = useRef(false);
  useEffect(() => {
    if (arrivalHandled.current) return;
    arrivalHandled.current = true;
    // Wait a tick so the autosave/share-link restore in useLab runs first.
    window.setTimeout(() => {
      try {
        const hash = window.location.hash;
        const match = new RegExp(`[#&]${ASSIGNMENT_HASH}=([A-Za-z0-9_-]+)`).exec(hash);
        if (match) {
          const assignment = decodeAssignment(match[1]);
          startChallenge(assignmentToChallenge(assignment, `assignment-${match[1].slice(0, 24)}`));
          setMessage(`Assignment: ${assignment.title}. Build your answer, then press “Check my circuit”.`);
          return;
        }
        const taskId = new URLSearchParams(window.location.search).get("task");
        if (taskId) {
          setMessage("Opening your class task…");
          openClassTask(taskId)
            .then((opened) => {
              if (!opened) return;
              startChallenge(opened.challenge);
              setClassTask({ id: taskId, className: opened.className });
              setMessage(`${opened.challenge.title}. Build your answer, then press “Check my circuit”.`);
            })
            .catch((error: Error) => setMessage(error.message));
          return;
        }
        const templateId = new URLSearchParams(window.location.search).get("template");
        const template = templateId ? getTemplate(templateId) : undefined;
        if (template) loadTemplate(template);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "That link couldn't be opened.");
      }
    }, 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDocument = (next: CircuitDocument) => {
    setChallenge(null);
    setStep(null);
    lab.load(next);
    setMessage("Opened. Undo brings back your previous circuit.");
  };

  /* --------------------------------- view --------------------------------- */

  const noiseOn = noiseIsActive(doc.noise);
  const backendInfo = QUANTUM_BACKENDS.find((b) => b.id === backend);
  const status = sim.updating
    ? { text: "Simulating in the background…", tone: "text-blue-300" }
    : !sim.validation.valid
    ? { text: `${sim.validation.errors.length} issue${sim.validation.errors.length > 1 ? "s" : ""}`, tone: "text-red-300" }
    : { text: step !== null ? `Stepping · column ${step + 1}` : "Ready", tone: step !== null ? "text-blue-300" : "text-emerald-300" };

  const toolbarButton =
    "inline-flex items-center gap-1.5 bg-[#0f1a2b] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-[#13213a] disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="min-h-screen w-full bg-[#050b14] text-slate-100">
      {/* ============================ Header ============================ */}
      <header className="bg-[#07101d]">
        <div className="flex flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-400">
              <span className="h-1.5 w-1.5 bg-blue-500" /> Quantum Lab
              <span className={`normal-case tracking-normal ${status.tone}`}>· {status.text}</span>
            </p>
            <input
              value={doc.name ?? ""}
              onChange={(event) => lab.setName(event.target.value)}
              placeholder="Untitled circuit"
              aria-label="Circuit name"
              className="mt-1 w-full max-w-md bg-transparent text-xl font-semibold text-white outline-none placeholder:text-slate-500 focus:bg-[#0f1a2b] sm:text-2xl"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setDialog("library")} className={toolbarButton}>
              <BookOpen size={14} /> Library
            </button>
            <button type="button" onClick={() => setDialog("challenges")} className={toolbarButton}>
              <Target size={14} /> Challenges
            </button>
            <button type="button" onClick={() => setDialog("files")} className={toolbarButton}>
              <FolderOpen size={14} /> Files
            </button>
            <button type="button" onClick={() => setDialog("limits")} className={toolbarButton} title="What the lab can and can't do">
              <CircleHelp size={14} /> Limits & tips
            </button>
            <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
            <button type="button" onClick={lab.undo} disabled={!lab.canUndo} className={toolbarButton} aria-label="Undo" title="Undo (Ctrl+Z)">
              <Undo2 size={14} />
            </button>
            <button type="button" onClick={lab.redo} disabled={!lab.canRedo} className={toolbarButton} aria-label="Redo" title="Redo (Ctrl+Y)">
              <Redo2 size={14} />
            </button>
            <button type="button" onClick={lab.compact} className={toolbarButton} title="Remove empty columns">
              <Columns3 size={14} /> Compact
            </button>
            <button
              type="button"
              onClick={() => {
                if (doc.ops.length) logActivity({ activityType: "circuit_reset", qubits: doc.qubits, gateCount: doc.ops.length, metadata: { labVersion: 2 } });
                lab.clear();
                setLastAction("Circuit cleared. Undo brings it back.");
              }}
              className={toolbarButton}
              title="Remove all gates"
            >
              <Eraser size={14} /> Clear
            </button>
          </div>
        </div>

        {/* Run bar */}
        <div className="flex flex-wrap items-center gap-2 bg-[#0a1424] px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 bg-[#0f1a2b] px-2 py-1">
            <Rows3 size={14} className="text-slate-500" />
            <span className="px-1 text-[11px] text-slate-400">Qubits</span>
            <button
              type="button"
              onClick={() => lab.setQubits(doc.qubits - 1)}
              disabled={doc.qubits <= 1 || Boolean(challenge) || Boolean(editingBlock)}
              className="p-1.5 text-slate-300 hover:text-white disabled:opacity-30"
              aria-label="Remove a qubit"
            >
              <Minus size={13} />
            </button>
            <span className="w-6 text-center font-mono text-sm text-white">{doc.qubits}</span>
            <button
              type="button"
              onClick={() => {
                if (editingBlock) setMessage("A block's size is fixed while you edit it.");
                else if (challenge) setMessage("This challenge has a fixed number of qubits.");
                else if (doc.qubits >= MAX_QUBITS)
                  setMessage(`${MAX_QUBITS} qubits is the maximum: each extra qubit doubles the memory a simulator needs. Export the code (Code tab) to go further.`);
                else lab.setQubits(doc.qubits + 1);
              }}
              aria-disabled={doc.qubits >= MAX_QUBITS || Boolean(challenge)}
              title={doc.qubits >= MAX_QUBITS ? `Maximum ${MAX_QUBITS} qubits` : "Add a qubit"}
              className={`p-1.5 text-slate-300 hover:text-white ${doc.qubits >= MAX_QUBITS || challenge ? "opacity-30" : ""}`}
              aria-label="Add a qubit"
            >
              <Plus size={13} />
            </button>
          </div>

          <EnginePicker backend={backend} onChange={setBackend} />

          <label className="flex items-center gap-2 bg-[#0f1a2b] px-3 py-1.5 text-[11px] text-slate-400">
            Shots
            <select
              value={shots}
              onChange={(event) => setShots(Number(event.target.value))}
              className="bg-transparent font-mono text-xs font-semibold text-white outline-none"
              aria-label="Shots"
            >
              {SHOTS.map((s) => (
                <option key={s} value={s} className="bg-[#0f1a2b]">
                  {s.toLocaleString()}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => setDialog("noise")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold ${noiseOn ? "bg-amber-500/20 text-amber-200" : "bg-[#0f1a2b] text-slate-300 hover:bg-[#13213a]"}`}
          >
            <Waves size={14} /> Noise {noiseOn ? "on" : "off"}
          </button>

          <button
            type="button"
            onClick={runCircuit}
            disabled={running}
            className="ml-auto inline-flex min-w-[150px] items-center justify-center gap-2 bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            <Play size={15} /> {running ? "Running…" : `Run ${shots.toLocaleString()} shots`}
          </button>
        </div>
        <div className="bg-[#0a1424] px-4 pb-3 text-[11px] text-slate-500 sm:px-6 lg:px-8">
          {backendInfo?.description}
          {backend !== "local" && <StartingNotice running={running} />}
        </div>
      </header>

      {editingBlock && (
        <div className="mx-2 mt-2 flex flex-wrap items-center justify-between gap-3 bg-amber-500/15 px-4 py-3">
          <p className="text-xs text-amber-100">
            <span className="font-semibold">Editing block “{editingBlock.name}”</span> ({doc.qubits} qubit{doc.qubits > 1 ? "s" : ""}). Change its gates, then save: every place
            the block is used, including controlled and inverted ones, is updated.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => finishBlockEdit(true)} className="bg-amber-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-amber-400">
              Save block
            </button>
            <button type="button" onClick={() => finishBlockEdit(false)} className="bg-[#13213a] px-3 py-1.5 text-xs text-slate-200 hover:bg-[#1a2c4c]">
              Cancel
            </button>
          </div>
        </div>
      )}
      {firstVisit.show && <PrecautionsCard onDismiss={firstVisit.dismiss} onShowLimits={() => setDialog("limits")} />}
      <NoticeStrip notices={notices} offline={!online} />

      {/* ============================ Workspace ============================ */}
      {/* Phones: canvas → palette → inspector → results. Desktop: three columns. */}
      <div className="grid gap-2 p-2 lg:grid-cols-[250px_minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-2 lg:col-start-2 lg:row-start-1">
          {challenge && (
            <div className="lg:hidden">
              <ActiveChallenge
                challenge={challenge}
                doc={doc}
                onExit={() => setChallenge(null)}
                onShowSolution={showSolution}
                onRecord={(passed, gates, usedSolution) => record(challenge.id, passed, gates, usedSolution)}
                onNext={nextChallenge ? () => startChallenge(nextChallenge) : null}
                onCheck={classTask ? (circuit) => checkClassTask(classTask.id, circuit) : undefined}
                className={classTask?.className}
              />
            </div>
          )}

          <section className="bg-[#0a1220] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
              <p className={`text-[11px] ${lastAction ? "text-emerald-300" : "text-slate-500"}`} role="status" aria-live="polite">
                {lastAction ??
                  (tool
                    ? "Click a wire to place the gate · Esc to stop"
                    : "Drag gates from the palette · click column numbers to step through time · Shift+click to multi-select")}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  disabled={lastColumn < 0}
                  className={`px-2 py-1 text-[11px] font-semibold disabled:opacity-40 ${playing ? "bg-amber-500/30 text-amber-100" : "bg-[#13213a] text-slate-200 hover:bg-[#1a2c4c]"}`}
                  title="Play the circuit column by column (Space)"
                >
                  {playing ? "❚❚ Pause" : "▶ Play"}
                </button>
                {lab.selection.length > 0 && (
                  <button type="button" onClick={() => copySelection(false)} className="bg-[#13213a] px-2 py-1 text-[11px] text-slate-300 hover:bg-[#1a2c4c]" title="Copy the selected gates (Ctrl+C)">
                    Copy
                  </button>
                )}
                {clipboard && (
                  <button type="button" onClick={() => void paste()} className="bg-[#13213a] px-2 py-1 text-[11px] text-slate-300 hover:bg-[#1a2c4c]" title="Paste after the last column, or after the step marker (Ctrl+V)">
                    Paste
                  </button>
                )}
                {step !== null && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStep(Math.max(0, step - 1))}
                      className="bg-[#13213a] px-2 py-1 text-[11px] text-slate-200"
                    >
                      ◀
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(step + 1 < doc.columns ? step + 1 : null)}
                      className="bg-[#13213a] px-2 py-1 text-[11px] text-slate-200"
                    >
                      ▶
                    </button>
                    <button type="button" onClick={() => setStep(null)} className="bg-blue-600 px-2 py-1 text-[11px] text-white">
                      Whole circuit
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    doc.columns >= MAX_COLUMNS
                      ? setMessage(`A circuit can have at most ${MAX_COLUMNS} columns. Compact it or group repeated parts into a block.`)
                      : lab.insertColumn(step !== null ? step + 1 : 0)
                  }
                  className="bg-[#13213a] px-2 py-1 text-[11px] text-slate-300 hover:bg-[#1a2c4c]"
                  title="Insert an empty column (at the step marker, or at the start)"
                >
                  + column
                </button>
                {step !== null && (
                  <button
                    type="button"
                    onClick={() => lab.deleteColumn(step)}
                    className="bg-[#13213a] px-2 py-1 text-[11px] text-slate-300 hover:bg-red-500/20"
                    title="Delete the column at the step marker"
                  >
                    − column
                  </button>
                )}
              </div>
            </div>
            <CircuitCanvas
              lab={lab}
              tool={tool}
              step={step}
              onStep={setStep}
              reports={sim.reports}
              issues={issues}
              onMessage={setMessage}
              onAction={setLastAction}
              onOpenBloch={() => setTab("bloch")}
            />
          </section>
        </div>

        <aside className="bg-[#0a1220] p-3 lg:sticky lg:top-2 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:h-[calc(100vh-1rem)] lg:max-h-[860px] lg:self-start">
          <GatePalette lab={lab} tool={tool} onTool={setTool} allowed={challenge?.allowed} onMessage={setMessage} />
        </aside>

        <aside className="space-y-2 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:self-start">
          {challenge && (
            <div className="hidden lg:block">
              <ActiveChallenge
                challenge={challenge}
                doc={doc}
                onExit={() => setChallenge(null)}
                onShowSolution={showSolution}
                onRecord={(passed, gates, usedSolution) => record(challenge.id, passed, gates, usedSolution)}
                onNext={nextChallenge ? () => startChallenge(nextChallenge) : null}
                onCheck={classTask ? (circuit) => checkClassTask(classTask.id, circuit) : undefined}
                className={classTask?.className}
              />
            </div>
          )}
          <div className="bg-[#0a1220] p-4">
            <Inspector lab={lab} metrics={sim.metrics} onMessage={setMessage} onEditBlock={editingBlock ? undefined : editBlock} />
          </div>
          <div className="bg-[#0a1220] p-4">
            <ParametersPanel lab={lab} />
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          <section className="bg-[#0a1220]">
            <div className="flex gap-1 overflow-x-auto bg-[#0b1626] p-1.5" role="tablist" aria-label="Results">
              {TABS.map((t) => {
                const count = t.id === "issues" ? issues.length : 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`shrink-0 px-3 py-2 text-xs font-semibold transition ${tab === t.id ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
                  >
                    {t.label}
                    {count > 0 && (
                      <span
                        className={`ml-1.5 px-1 font-mono text-[10px] ${sim.validation.errors.length ? "bg-red-500/30 text-red-100" : "bg-amber-500/25 text-amber-100"}`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="p-4 sm:p-5">
              {runError && tab === "results" && (
                <div className="mb-4 flex gap-2 bg-red-500/10 p-3 text-xs text-red-200">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {runError}
                </div>
              )}
              {sim.buildError && tab !== "issues" && tab !== "code" && (
                <div className="mb-4 bg-red-500/10 p-3 text-xs text-red-200">{sim.buildError}</div>
              )}
              {step !== null && ["results", "state", "bloch", "entanglement", "observables", "unitary"].includes(tab) && (
                <p className="mb-3 text-[11px] text-blue-300">Showing the state after column {step + 1}.</p>
              )}

              {tab === "results" && <ResultsPanel
                  qubits={doc.qubits}
                  measured={measuredQubits}
                  live={sim.result}
                  run={run}
                  liveNoise={sim.liveNoise}
                  readout={sim.liveNoise && doc.noise ? doc.noise.readout : 0}
                  onMeasured={(outcome) =>
                    logActivity({
                      activityType: "measurement",
                      qubits: doc.qubits,
                      shots: 1,
                      measurementResult: outcome,
                      metadata: { labVersion: 2 },
                    })
                  }
                />}
              {tab === "state" && (
                  <StateTab live={sim.result}>
                    <StatePanel live={sim.result} purity={sim.purity} />
                  </StateTab>
                )}
                {tab === "entanglement" && <EntanglementPanel live={sim.result} />}
              {tab === "chip" && <ChipPanel doc={doc} valid={sim.validation.valid} shots={shots} state={chipView} onState={setChipView} />}
              {tab === "bloch" && <BlochPanel reports={sim.reports} />}
              {tab === "observables" && <ObservablesPanel doc={doc} live={sim.result} liveNoise={sim.liveNoise} onObservable={lab.setObservable} onSetParams={(params) => lab.commit({ ...doc, params: { ...doc.params, ...params } })} />}
              {tab === "optimize" && (
                <OptimizePanel
                  doc={doc}
                  liveNoise={sim.liveNoise}
                  onApply={(params, start) => {
                    // Restore the start values silently so Undo returns to them.
                    lab.setParamsSilently(start);
                    lab.commit({ ...doc, params: { ...doc.params, ...params } });
                  }}
                  onPreview={lab.setParamsSilently}
                  onObservable={lab.setObservable}
                  onMessage={setMessage}
                />
              )}
              {tab === "unitary" && <UnitaryPanel qubits={doc.qubits} flat={sim.flat} />}
              {tab === "code" && <CodePanel doc={doc} />}
              {tab === "tutor" && <TutorPanel doc={doc} live={sim.result} reports={sim.reports} chip={chipContext} />}
              {tab === "issues" && (
                <div className="space-y-1.5">
                  {issues.length === 0 && <p className="text-xs text-emerald-300">No issues. The circuit is valid on every engine.</p>}
                  {issues.map((issue, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => issue.gateId && lab.select([issue.gateId])}
                      className={`block w-full p-3 text-left text-xs ${issue.severity === "error" ? "bg-red-500/10 text-red-200" : "bg-amber-500/10 text-amber-200"}`}
                    >
                      {issue.message}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Toast. Below lg it sits above the floating AI Tutor button
          (bottom-right), which would otherwise cover it. */}
      {message && (
        <div
          className="fixed bottom-24 left-1/2 z-50 lg:bottom-4 w-[min(92vw,520px)] -translate-x-1/2 bg-[#13213a] px-4 py-3 text-xs text-slate-100 shadow-2xl"
          role="status"
          aria-live="polite"
        >
          {message}
        </div>
      )}

      <TemplateLibrary open={dialog === "library"} onClose={() => setDialog(null)} onLoad={loadTemplate} />
      <ChallengeBrowser open={dialog === "challenges"} onClose={() => setDialog(null)} onStart={startChallenge} progress={progress} synced={synced} onCreateAssignment={() => setDialog("assignment")} />
      <AssignmentBuilder open={dialog === "assignment"} onClose={() => setDialog(null)} doc={doc} onMessage={setMessage} />
      <FileMenu open={dialog === "files"} onClose={() => setDialog(null)} doc={doc} onLoad={loadDocument} onMessage={setMessage} />
      <LimitsDialog open={dialog === "limits"} onClose={() => setDialog(null)} />
      <NoiseSettings open={dialog === "noise"} onClose={() => setDialog(null)} noise={doc.noise} qubits={doc.qubits} onChange={lab.setNoise} />
    </div>
  );
}
