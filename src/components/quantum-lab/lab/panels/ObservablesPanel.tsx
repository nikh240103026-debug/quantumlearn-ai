"use client";

import { useEffect, useMemo, useState } from "react";

import type { CircuitDocument } from "@/lib/quantum/types";
import type { EngineResult } from "@/lib/quantum/engine";
import { simulate } from "@/lib/quantum/engine";
import { flattenCircuit } from "@/lib/quantum/circuit";
import { expectation, observableSpectrum, parseObservable, MAX_EXACT_QUBITS, type PauliTerm } from "@/lib/quantum/analysis";

import { LineChart, PanelTitle, SmallButton, Stat } from "../ui";
import Landscape from "./Landscape";

type Props = {
  doc: CircuitDocument;
  live: EngineResult | null;
  liveNoise: boolean;
  onObservable: (value: string) => void;
  onSetParams?: (params: Record<string, number>) => void;
};

export function useObservable(text: string, qubits: number): { terms: PauliTerm[] | null; error: string | null } {
  return useMemo(() => {
    try {
      return { terms: parseObservable(text, qubits), error: null };
    } catch (error) {
      return { terms: null, error: error instanceof Error ? error.message : "Invalid observable" };
    }
  }, [text, qubits]);
}

const termLabel = (term: PauliTerm) =>
  term.paulis.length ? term.paulis.map((p) => `${p.op}${p.qubit}`).join(" ") : "I";

export default function ObservablesPanel({ doc, live, liveNoise, onObservable, onSetParams }: Props) {
  const [text, setText] = useState(doc.observable ?? "Z0");
  useEffect(() => setText(doc.observable ?? "Z0"), [doc.observable]);

  const { terms, error } = useObservable(text, doc.qubits);
  const value = terms && live ? expectation(live, terms) : null;
  const spectrum = useMemo(() => (terms ? observableSpectrum(terms, doc.qubits) : null), [terms, doc.qubits]);

  const symbols = Object.keys(doc.params);
  const [sweepParam, setSweepParam] = useState<string>("");
  const [sweep, setSweep] = useState<Array<[number, number]>>([]);
  const param = symbols.includes(sweepParam) ? sweepParam : symbols[0] ?? "";

  function runSweep() {
    if (!terms || !param) return;
    const points: Array<[number, number]> = [];
    for (let k = 0; k <= 60; k++) {
      const x = -Math.PI + (k / 60) * 2 * Math.PI;
      try {
        const flat = flattenCircuit(doc.ops, doc.blocks, { ...doc.params, [param]: x });
        points.push([x, expectation(simulate(doc.qubits, flat, { noise: liveNoise ? doc.noise : null }), terms)]);
      } catch {
        return;
      }
    }
    setSweep(points);
  }

  return (
    <div>
      <PanelTitle eyebrow="Measurement theory" title="Expectation values ⟨O⟩" />

      <label className="block text-[11px] text-slate-400" htmlFor="observable">
        Observable as a sum of Pauli strings, e.g. <code className="text-slate-300">Z0 Z1 + 0.5 X0 − Y2</code> or <code className="text-slate-300">ZZI</code>
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="observable"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => text !== doc.observable && onObservable(text)}
          className="min-w-0 flex-1 bg-[#13213a] px-3 py-2 font-mono text-xs text-white outline-none focus:bg-[#1a2c4c]"
          spellCheck={false}
        />
      </div>
      {error && <p className="mt-1.5 text-[11px] text-red-300">{error}</p>}

      <div className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <Stat label="⟨O⟩" value={value === null ? "—" : value.toFixed(6)} />
        {spectrum && <Stat label="Min eigenvalue" value={spectrum[0].toFixed(6)} hint="Exact ground-state value (diagonalisation)." />}
        {spectrum && <Stat label="Max eigenvalue" value={spectrum[spectrum.length - 1].toFixed(6)} />}
        {spectrum && value !== null && (
          <Stat label="Gap to ground" value={(value - spectrum[0]).toExponential(2)} tone={value - spectrum[0] < 1.6e-3 ? "good" : "default"} hint="Chemical accuracy is 1.6 mHa." />
        )}
      </div>
      {!spectrum && terms && doc.qubits > MAX_EXACT_QUBITS && (
        <p className="mt-2 text-[10px] text-slate-500">Exact eigenvalues are computed up to {MAX_EXACT_QUBITS} qubits.</p>
      )}

      {terms && live && terms.length > 1 && terms.length <= 40 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Terms</p>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {terms.map((term, index) => {
              const v = expectation(live, [{ ...term, coefficient: 1 }]);
              return (
                <div key={index} className="flex items-center justify-between bg-[#0f1a2b] px-3 py-1.5 font-mono text-[11px]">
                  <span className="text-slate-300">{term.coefficient.toFixed(4)} · {termLabel(term)}</span>
                  <span className="text-slate-400">⟨⟩ = {v.toFixed(4)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-6">
        <PanelTitle eyebrow="Landscape" title="Parameter sweep">
          {symbols.length > 0 && (
            <>
              <select
                value={param}
                onChange={(event) => setSweepParam(event.target.value)}
                className="bg-[#13213a] px-2 py-1.5 font-mono text-[11px] text-white outline-none"
                aria-label="Parameter to sweep"
              >
                {symbols.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <SmallButton tone="primary" onClick={runSweep} disabled={!terms}>Sweep −π…π</SmallButton>
            </>
          )}
        </PanelTitle>
        {symbols.length === 0 ? (
          <p className="text-[11px] text-slate-500">Use a named angle (e.g. theta) in a gate to sweep it.</p>
        ) : (
          <LineChart
            series={[{ points: sweep, color: "#60a5fa", label: "⟨O⟩" }]}
            xLabel={`${param} (radians)`}
            yLabel="⟨O⟩"
            reference={spectrum ? { value: spectrum[0], label: "ground" } : undefined}
          />
        )}
      </div>
      <div className="mt-6">
        <PanelTitle eyebrow="Landscape" title="Two-parameter landscape" />
        <Landscape doc={doc} terms={terms} noisy={liveNoise} onPick={(params) => onSetParams?.(params)} />
      </div>
    </div>
  );
}
