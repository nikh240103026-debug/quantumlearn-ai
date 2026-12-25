"use client";

import { useEffect, useMemo, useState } from "react";
import { Link2, X } from "lucide-react";

import type { CircuitDocument } from "@/lib/quantum/types";
import { PALETTE } from "@/lib/quantum/gates";
import { ASSIGNMENT_HASH, createAssignment, encodeAssignment, type AssignmentCheck } from "@/lib/quantum/assignments";
import { paletteKey } from "@/lib/quantum/challenges";
import AssignToClass from "./AssignToClass";

type Props = {
  open: boolean;
  onClose: () => void;
  doc: CircuitDocument;
  onMessage: (message: string) => void;
};

const CHECKS: Array<{ id: AssignmentCheck; label: string; description: string }> = [
  { id: "state", label: "Same final state", description: "Students must prepare the same quantum state (global phase ignored)." },
  { id: "distribution", label: "Same measurement results", description: "Only the outcome probabilities of the chosen qubits must match. Phases don't matter." },
  { id: "unitary", label: "Same unitary", description: "The whole circuit must act identically on every input (e.g. “build SWAP from CNOTs”). No measurements." },
];

export default function AssignmentBuilder({ open, onClose, doc, onMessage }: Props) {
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [check, setCheck] = useState<AssignmentCheck>("state");
  const [measured, setMeasured] = useState<number[]>([]);
  const [startColumns, setStartColumns] = useState(0);
  const [restrict, setRestrict] = useState(false);
  const [allowed, setAllowed] = useState<string[]>([]);
  const [maxGates, setMaxGates] = useState<number | "">("");
  const [hints, setHints] = useState("");
  const [explanation, setExplanation] = useState("");
  const [showSolution, setShowSolution] = useState(true);
  const [link, setLink] = useState<string | null>(null);

  const usedKeys = useMemo(() => [...new Set(doc.ops.map(paletteKey))].filter((k) => PALETTE.some((p) => p.key === k)), [doc.ops]);
  const lastColumn = doc.ops.reduce((max, op) => Math.max(max, op.column), -1);

  useEffect(() => {
    if (!open) return;
    setTitle(doc.name ? `${doc.name}` : "");
    setAllowed(usedKeys);
    setMeasured(Array.from({ length: doc.qubits }, (_, q) => q));
    setLink(null);
  }, [open, doc.name, doc.qubits, usedKeys]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hasDynamic = doc.ops.some((op) => op.gate === "M" || op.gate === "RESET" || op.condition);

  function build() {
    if (!doc.ops.length) {
      onMessage("Build the solution circuit in the lab first; the assignment is checked against it.");
      return;
    }
    if (check === "unitary" && hasDynamic) {
      onMessage("A unitary check can't include measurements, resets or conditions. Choose another check.");
      return;
    }
    try {
      const assignment = createAssignment(doc, {
        title,
        goal,
        check,
        measured,
        startColumns,
        allowed: restrict ? allowed : undefined,
        maxGates: maxGates === "" ? undefined : maxGates,
        hints: hints.split("\n"),
        explanation,
        showSolution,
      });
      const url = `${window.location.origin}/quantum-lab#${ASSIGNMENT_HASH}=${encodeAssignment(assignment)}`;
      if (url.length > 30000) {
        onMessage("This circuit is too large for an assignment link.");
        return;
      }
      setLink(url);
      void navigator.clipboard?.writeText(url).catch(() => undefined);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Couldn't create the assignment.");
    }
  }

  const field = "w-full bg-[#13213a] px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:bg-[#1a2c4c]";

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Create an assignment">
      <div className="flex max-h-full w-full max-w-2xl flex-col bg-[#0a1220] sm:max-h-[90vh]">
        <div className="flex items-center justify-between bg-[#0f1a2b] px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">For teachers</p>
            <h2 className="text-lg font-semibold text-white">Create an assignment from this circuit</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 text-xs text-slate-300">
          <p className="bg-[#0f1a2b] p-3 leading-5 text-slate-400">
            The circuit in the lab right now ({doc.qubits} qubits, {doc.ops.length} gates) is the <span className="text-white">model solution</span>. Students
            get a link that opens the lab in challenge mode and checks their circuit against it automatically.
          </p>

          <label className="block">
            <span className="mb-1 block text-slate-400">Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Prepare a GHZ state" className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-slate-400">Instructions for students</span>
            <textarea value={goal} onChange={(e) => setGoal(e.target.value)} rows={3} maxLength={1500} placeholder="What should they build, and why?" className={field} />
          </label>

          <div>
            <span className="mb-1 block text-slate-400">How to check</span>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {CHECKS.map((c) => (
                <button key={c.id} type="button" onClick={() => setCheck(c.id)} className={`p-3 text-left ${check === c.id ? "bg-blue-600/25" : "bg-[#0f1a2b] hover:bg-[#13213a]"}`}>
                  <span className="block font-semibold text-white">{c.label}</span>
                  <span className="mt-1 block text-[11px] leading-4 text-slate-400">{c.description}</span>
                </button>
              ))}
            </div>
            {check === "distribution" && (
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="mr-1 text-slate-400">Compare qubits</span>
                {Array.from({ length: doc.qubits }, (_, q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setMeasured((m) => (m.includes(q) ? m.filter((x) => x !== q) : [...m, q].sort((a, b) => a - b)))}
                    className={`px-2 py-1 font-mono text-[11px] ${measured.includes(q) ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-400"}`}
                  >
                    q{q}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-slate-400">Give students the first columns as locked gates (an oracle, an error, a setup)</span>
            <select value={startColumns} onChange={(e) => setStartColumns(Number(e.target.value))} className={field}>
              <option value={0}>Nothing: start from an empty circuit</option>
              {Array.from({ length: Math.max(0, lastColumn) }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>Columns 1–{n} (locked)</option>
              ))}
            </select>
          </label>

          <div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={restrict} onChange={(e) => setRestrict(e.target.checked)} className="accent-blue-500" />
              Only allow certain gates
            </label>
            {restrict && (
              <div className="mt-2 flex flex-wrap gap-1">
                {PALETTE.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setAllowed((a) => (a.includes(p.key) ? a.filter((k) => k !== p.key) : [...a, p.key]))}
                    className={`px-2 py-1 text-[11px] font-semibold ${allowed.includes(p.key) ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-400"}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2">
            Maximum number of gates (optional)
            <input
              type="number"
              min={1}
              max={500}
              value={maxGates}
              onChange={(e) => setMaxGates(e.target.value === "" ? "" : Math.max(1, Number(e.target.value)))}
              className="w-24 bg-[#13213a] px-2 py-1 text-white outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-slate-400">Hints, one per line (revealed one at a time)</span>
            <textarea value={hints} onChange={(e) => setHints(e.target.value)} rows={3} className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-slate-400">Explanation shown after solving</span>
            <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={2} className={field} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showSolution} onChange={(e) => setShowSolution(e.target.checked)} className="accent-blue-500" />
            Let students reveal the model solution
          </label>

          <p className="text-[11px] leading-4 text-amber-200/80">
            The link contains the whole assignment, including the model solution, so a determined student could decode it. Adding the task to a
            class instead keeps the solution on our server and shows you who solved it.
          </p>

          {link && (
            <div className="bg-emerald-500/10 p-3">
              <p className="font-semibold text-emerald-200">Link ready and copied. Add it to a class, or share it yourself.</p>
              <input readOnly value={link} onFocus={(e) => e.target.select()} className="mt-2 w-full bg-[#050b14] px-2 py-1.5 font-mono text-[10px] text-slate-300" aria-label="Assignment link" />
              <AssignToClass key={link} link={link} />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 bg-[#0f1a2b] px-5 py-3">
          <button type="button" onClick={onClose} className="bg-[#13213a] px-4 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">Close</button>
          <button type="button" onClick={build} className="flex items-center gap-1.5 bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500">
            <Link2 size={13} /> Create link
          </button>
        </div>
      </div>
    </div>
  );
}
