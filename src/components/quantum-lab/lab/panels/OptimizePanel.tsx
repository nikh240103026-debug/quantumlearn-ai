"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Square } from "lucide-react";

import type { CircuitDocument } from "@/lib/quantum/types";
import { simulate } from "@/lib/quantum/engine";
import { flattenCircuit } from "@/lib/quantum/circuit";
import { expectation, observableSpectrum } from "@/lib/quantum/analysis";
import { gradient, sampledExpectation, type GradientEntry } from "@/lib/quantum/gradients";
import { OPTIMIZERS, createOptimizer, type OptimizerName, type OptimizerStep } from "@/lib/quantum/optimizer";

import { LineChart, PanelTitle, SmallButton, Stat } from "../ui";
import { useObservable } from "./ObservablesPanel";

type Props = {
  doc: CircuitDocument;
  liveNoise: boolean;
  onApply: (params: Record<string, number>, start: Record<string, number>) => void;
  onPreview: (params: Record<string, number>) => void;
  onObservable: (value: string) => void;
  onMessage: (message: string) => void;
};

export default function OptimizePanel({ doc, liveNoise, onApply, onPreview, onObservable, onMessage }: Props) {
  const [text, setText] = useState(doc.observable ?? "Z0");
  useEffect(() => setText(doc.observable ?? "Z0"), [doc.observable]);
  const { terms, error } = useObservable(text, doc.qubits);

  const symbols = Object.keys(doc.params);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const active = (chosen ?? symbols).filter((s) => symbols.includes(s));
  const [optimizer, setOptimizer] = useState<OptimizerName>("nelder-mead");
  const [maxIterations, setMaxIterations] = useState(200);
  const [shots, setShots] = useState<number | null>(null);
  const [gradients, setGradients] = useState<GradientEntry[] | null>(null);
  const [direction, setDirection] = useState<"min" | "max">("min");
  const [history, setHistory] = useState<OptimizerStep[]>([]);
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);
  const spectrum = useMemo(() => (terms ? observableSpectrum(terms, doc.qubits) : null), [terms, doc.qubits]);

  useEffect(() => () => {
    stopRef.current = true;
  }, []);

  // The optimiser runs on this device: warn before leaving mid-run.
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  function run() {
    if (!terms || active.length === 0) return;
    if (text !== doc.observable) onObservable(text);

    const sign = direction === "min" ? 1 : -1;
    const base = { ...doc.params };
    const noise = liveNoise ? doc.noise : null;
    const paramsFrom = (x: number[]) => {
      const params = { ...base };
      active.forEach((name, i) => (params[name] = x[i]));
      return params;
    };
    const cost = (x: number[]) => {
      const result = simulate(doc.qubits, flattenCircuit(doc.ops, doc.blocks, paramsFrom(x)), { noise });
      if (!shots) return sign * expectation(result, terms);
      // Finite shots: each Pauli term is estimated from ±1 outcomes, like on hardware.
      const perTerm = terms.map((term) => ({
        coefficient: term.coefficient,
        value: expectation(result, [{ ...term, coefficient: 1 }]),
        identity: term.paulis.length === 0,
      }));
      return sign * sampledExpectation(perTerm, shots);
    };
    const gradientFn = (x: number[]) => {
      const entries = gradient({ doc, terms, noise }, active, paramsFrom(x));
      return { gradient: entries.map((e) => sign * e.value), evaluations: entries.reduce((sum, e) => sum + e.evaluations, 0) };
    };

    let generator;
    try {
      cost(active.map((name) => base[name]));
      generator = createOptimizer(optimizer, cost, active.map((name) => base[name]), { maxIterations, gradient: gradientFn });
    } catch (err) {
      setHistory([]);
      onMessage(err instanceof Error ? err.message : "Can't evaluate the circuit.");
      return;
    }

    stopRef.current = false;
    setRunning(true);
    setHistory([]);
    const steps: OptimizerStep[] = [];
    let best: OptimizerStep | null = null;

    const tick = () => {
      const started = performance.now();
      let done = false;
      while (performance.now() - started < 30) {
        const next = generator.next();
        if (next.done) {
          done = true;
          break;
        }
        const step = { ...next.value, value: sign * next.value.value };
        steps.push(step);
        if (!best || sign * step.value < sign * best.value) best = step;
      }
      setHistory([...steps]);
      if (best) onPreview(Object.fromEntries(active.map((name, i) => [name, best!.x[i]])));

      if (done || stopRef.current) {
        setRunning(false);
        if (best) onApply(Object.fromEntries(active.map((name, i) => [name, best!.x[i]])), Object.fromEntries(active.map((name) => [name, base[name]])));
        return;
      }
      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  const best = history.length ? history.reduce((a, b) => (direction === "min" ? (b.value < a.value ? b : a) : b.value > a.value ? b : a)) : null;

  return (
    <div>
      <PanelTitle eyebrow="Variational algorithms" title="Optimise parameters (VQE / QAOA)" />

      {symbols.length === 0 ? (
        <p className="text-xs leading-5 text-slate-400">
          Give some gates named angles (type <code className="text-slate-200">theta</code> as an RY angle, for example), or load the
          VQE or QAOA template from the library.
        </p>
      ) : (
        <>
          <label className="block text-[11px] text-slate-400" htmlFor="opt-observable">Cost observable (Hamiltonian)</label>
          <input
            id="opt-observable"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="mt-1.5 w-full bg-[#13213a] px-3 py-2 font-mono text-xs text-white outline-none"
            spellCheck={false}
          />
          {error && <p className="mt-1.5 text-[11px] text-red-300">{error}</p>}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-[11px] text-slate-400">
              Optimiser
              <select value={optimizer} onChange={(event) => setOptimizer(event.target.value as OptimizerName)} className="mt-1 block w-full bg-[#13213a] px-2 py-1.5 text-xs text-white outline-none">
                {OPTIMIZERS.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
            <label className="text-[11px] text-slate-400">
              Goal
              <select value={direction} onChange={(event) => setDirection(event.target.value as "min" | "max")} className="mt-1 block w-full bg-[#13213a] px-2 py-1.5 text-xs text-white outline-none">
                <option value="min">Minimise ⟨H⟩</option>
                <option value="max">Maximise ⟨H⟩</option>
              </select>
            </label>
            <label className="text-[11px] text-slate-400">
              Max iterations
              <input type="number" min={10} max={2000} value={maxIterations} onChange={(event) => setMaxIterations(Math.max(10, Math.min(2000, event.target.valueAsNumber || 200)))} className="mt-1 block w-full bg-[#13213a] px-2 py-1.5 font-mono text-xs text-white outline-none" />
            </label>
          </div>
          <p className="mt-2 text-[10px] text-slate-500">{OPTIMIZERS.find((o) => o.id === optimizer)?.description}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <label className="flex items-center gap-2">
              Each ⟨H⟩ from
              <select
                value={shots ?? 0}
                onChange={(event) => setShots(Number(event.target.value) || null)}
                className="bg-[#13213a] px-2 py-1 text-xs text-white outline-none"
                aria-label="Shots per evaluation"
              >
                <option value={0}>exact values</option>
                <option value={100}>100 shots per term</option>
                <option value={1000}>1,000 shots per term</option>
                <option value={10000}>10,000 shots per term</option>
              </select>
            </label>
            {shots && <span className="text-amber-200/80">Shot noise on: like a real device, the cost is noisy. SPSA copes best.</span>}
          </div>

          <div className="mt-3">
            <SmallButton
              onClick={() => {
                if (!terms) return;
                try {
                  setGradients(gradient({ doc, terms, noise: liveNoise ? doc.noise : null }, active, doc.params));
                } catch (err) {
                  onMessage(err instanceof Error ? err.message : "Can't compute the gradient.");
                }
              }}
              disabled={!terms || active.length === 0}
            >
              Gradient at the current point
            </SmallButton>
            {gradients && (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[360px] text-left font-mono text-[11px]">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="py-1 pr-3 font-medium">Parameter</th>
                      <th className="py-1 pr-3 font-medium">∂⟨H⟩/∂θ</th>
                      <th className="py-1 pr-3 font-medium">Method</th>
                      <th className="py-1 font-medium">Circuit runs</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gradients.map((g) => (
                      <tr key={g.name} className="odd:bg-white/[0.02] text-slate-300">
                        <td className="py-1 pr-3">{g.name}</td>
                        <td className="py-1 pr-3">{g.value.toFixed(6)}</td>
                        <td className="py-1 pr-3 text-slate-400">{g.method}</td>
                        <td className="py-1 text-slate-400">{g.evaluations}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-1 text-[10px] text-slate-500">
                  Parameter shift: ∂⟨H⟩/∂θ = [⟨H⟩(θ+π/2) − ⟨H⟩(θ−π/2)]/2, exact for RX, RY, RZ, P, RXX, RYY and RZZ. Other uses fall back to finite differences.
                </p>
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-slate-500">Optimise</span>
            {symbols.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setChosen(active.includes(s) ? active.filter((x) => x !== s) : [...active, s])}
                className={`px-2 py-1 font-mono text-[11px] ${active.includes(s) ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-400"}`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="mt-4 flex gap-2">
            {running ? (
              <SmallButton tone="danger" onClick={() => (stopRef.current = true)}><Square size={12} /> Stop</SmallButton>
            ) : (
              <SmallButton tone="primary" onClick={run} disabled={!terms || active.length === 0}><Play size={12} /> Run optimiser</SmallButton>
            )}
          </div>
          {running && (
            <p className="mt-2 text-[11px] text-amber-200/90">
              Running on your device. Keep this tab open; leaving or closing it stops the optimiser.
            </p>
          )}
          {!running && doc.qubits >= 10 && (
            <p className="mt-2 text-[11px] text-slate-400">
              Each step re-simulates a {doc.qubits}-qubit circuit, so this can take a while on phones and older laptops.
            </p>
          )}

          <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <Stat label="Iterations" value={history.length} />
            <Stat label="Evaluations" value={history[history.length - 1]?.evaluations ?? 0} />
            <Stat label="Best ⟨H⟩" value={best ? best.value.toFixed(6) : "—"} />
            {spectrum && <Stat label="Exact optimum" value={(direction === "min" ? spectrum[0] : spectrum[spectrum.length - 1]).toFixed(6)} tone="good" />}
          </div>

          <div className="mt-4">
            <LineChart
              series={[{ points: history.map((s) => [s.iteration, s.value]), color: "#60a5fa", label: "⟨H⟩" }]}
              xLabel="iteration"
              yLabel="⟨H⟩"
              reference={spectrum ? { value: direction === "min" ? spectrum[0] : spectrum[spectrum.length - 1], label: "exact" } : undefined}
            />
          </div>
          {liveNoise && <p className="mt-2 text-[10px] text-amber-200/80">The noise model is on: the optimiser sees noisy expectation values.</p>}
          <p className="mt-2 text-[10px] leading-4 text-slate-500">The best parameters are written back to the circuit when the run ends (undo with Ctrl+Z).</p>
        </>
      )}
    </div>
  );
}
