"use client";

import { useMemo, useState } from "react";
import { Crosshair, RotateCcw } from "lucide-react";

import type { Complex } from "@/lib/quantum/types";
import type { EngineResult } from "@/lib/quantum/engine";
import { sampleCounts } from "@/lib/quantum/engine";
import { hellingerFidelity, stateFidelity, totalVariation } from "@/lib/quantum/analysis";

import { PanelTitle, SmallButton, Stat } from "../ui";

export type RunResult = {
  backend: string;
  shots: number;
  counts: Record<string, number>;
  probabilities?: number[];
  noisy: boolean;
  approximate: boolean;
  executionTimeMs?: number;
  note?: string;
  /** Extra details from cloud engines. */
  status?: string;
  jobId?: string;
  device?: string;
  qasm?: string;
  statevector?: Complex[] | null;
};

type Props = {
  qubits: number;
  /** Qubits with an M gate: the default view and the classical bits shown. */
  measured: number[];
  live: EngineResult | null;
  run: RunResult | null;
  liveNoise: boolean;
  /** Readout error applied to single-shot measurements when noise is on. */
  readout: number;
  onMeasured?: (outcome: string) => void;
};

function marginalize(values: Record<string, number>, keep: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(values)) {
    const k = keep.map((q) => key[q]).join("");
    out[k] = (out[k] ?? 0) + value;
  }
  return out;
}

export default function ResultsPanel({ qubits, measured: measuredQubits, live, run, liveNoise, readout, onMeasured }: Props) {
  const [keep, setKeep] = useState<number[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState<"basis" | "probability">("basis");
  const [shotsSeen, setShotsSeen] = useState<string[]>([]);
  const [showQasm, setShowQasm] = useState(false);
  const defaultKeep = measuredQubits.length ? measuredQubits : Array.from({ length: qubits }, (_, q) => q);
  const selected = (keep ?? defaultKeep).filter((q) => q < qubits);

  const ideal = useMemo(() => {
    if (!live) return {};
    const map: Record<string, number> = {};
    live.probabilities.forEach((p, i) => {
      if (p > 1e-12) map[i.toString(2).padStart(qubits, "0")] = p;
    });
    return marginalize(map, selected);
  }, [live, qubits, selected]);

  const measuredCounts = useMemo(() => (run ? marginalize(run.counts, selected) : null), [run, selected]);
  const totalShots = measuredCounts ? Object.values(measuredCounts).reduce((a, b) => a + b, 0) || 1 : 1;

  const measured = useMemo(() => {
    if (!measuredCounts) return null;
    const freq: Record<string, number> = {};
    for (const [k, v] of Object.entries(measuredCounts)) freq[k] = v / totalShots;
    return freq;
  }, [measuredCounts, totalShots]);

  // Agreement between a cloud engine's statevector and this page's simulator.
  const backendAgreement = useMemo(() => {
    if (!run?.statevector || !live || live.mode !== "vector" || live.branches.length !== 1) return null;
    const branch = live.branches[0];
    const mine = Array.from(branch.re, (re, i) => ({ re, im: branch.im[i] }));
    if (mine.length !== run.statevector.length) return null;
    return stateFidelity(mine, run.statevector);
  }, [run, live]);

  function measureOnce() {
    if (!live) return;
    const counts = sampleCounts(live.probabilities, qubits, 1, readout);
    const full = Object.keys(counts)[0];
    if (!full) return;
    const shown = selected.map((q) => full[q]).join("");
    setShotsSeen((list) => [shown, ...list].slice(0, 40));
    onMeasured?.(full);
  }

  const tally = useMemo(() => {
    const map: Record<string, number> = {};
    shotsSeen.forEach((k) => (map[k] = (map[k] ?? 0) + 1));
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [shotsSeen]);

  const keys = useMemo(() => {
    const set = new Set([...Object.keys(ideal), ...Object.keys(measured ?? {})]);
    const list = [...set].filter((k) => (ideal[k] ?? 0) > 1e-6 || (measured?.[k] ?? 0) > 0);
    list.sort((a, b) =>
      sort === "basis" ? parseInt(a, 2) - parseInt(b, 2) : Math.max(ideal[b] ?? 0, measured?.[b] ?? 0) - Math.max(ideal[a] ?? 0, measured?.[a] ?? 0),
    );
    return list;
  }, [ideal, measured, sort]);

  const visible = showAll ? keys : keys.slice(0, 64);
  const max = Math.max(1e-9, ...visible.map((k) => Math.max(ideal[k] ?? 0, measured?.[k] ?? 0)));

  const comparison = useMemo(() => {
    if (!measured) return null;
    const all = [...new Set([...Object.keys(ideal), ...Object.keys(measured)])];
    const p = all.map((k) => ideal[k] ?? 0);
    const q = all.map((k) => measured[k] ?? 0);
    return { hellinger: hellingerFidelity(p, q), tvd: totalVariation(p, q) };
  }, [ideal, measured]);

  const classical = useMemo(() => {
    if (!live || !live.collapsed || measuredQubits.length === 0) return [];
    const merged: Record<string, number> = {};
    for (const [bits, p] of Object.entries(live.classical)) {
      const key = measuredQubits.map((q) => bits[q]).join("");
      merged[key] = (merged[key] ?? 0) + p;
    }
    return Object.entries(merged).filter(([, p]) => p > 1e-9).sort((a, b) => b[1] - a[1]);
  }, [live, measuredQubits]);

  return (
    <div>
      <PanelTitle eyebrow="Outcomes" title={liveNoise ? "Probabilities with noise (exact)" : "Measurement probabilities"}>
        <SmallButton active={sort === "probability"} onClick={() => setSort(sort === "basis" ? "probability" : "basis")}>
          Sort: {sort === "basis" ? "basis order" : "most likely"}
        </SmallButton>
      </PanelTitle>

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] text-slate-500">Show qubits</span>
        {Array.from({ length: qubits }, (_, q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              const base = keep ?? defaultKeep;
              const next = base.includes(q) ? base.filter((x) => x !== q) : [...base, q].sort((a, b) => a - b);
              setKeep(next.length ? next : base);
            }}
            className={`px-2 py-1 font-mono text-[11px] ${selected.includes(q) ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-400"}`}
          >
            q{q}
          </button>
        ))}
        <SmallButton active={selected.length === qubits} onClick={() => setKeep(Array.from({ length: qubits }, (_, q) => q))}>All</SmallButton>
        {measuredQubits.length > 0 && measuredQubits.length < qubits && (
          <SmallButton active={keep === null} onClick={() => setKeep(null)}>Measured</SmallButton>
        )}
      </div>

      <div className="mb-5 bg-[#0b1424] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-white">Measure the current state</p>
            <p className="mt-0.5 max-w-xl text-[11px] leading-4 text-slate-400">
              One measurement collapses the state to a single basis state, picked at random with the probabilities below{liveNoise ? " (including readout error)" : ""}. Measure a few times to see the randomness.
            </p>
          </div>
          <div className="flex gap-1.5">
            <SmallButton tone="primary" onClick={measureOnce} disabled={!live}>
              <Crosshair size={12} /> Measure
            </SmallButton>
            {shotsSeen.length > 0 && (
              <SmallButton onClick={() => setShotsSeen([])} title="Clear the measurement history">
                <RotateCcw size={12} />
              </SmallButton>
            )}
          </div>
        </div>
        {shotsSeen.length > 0 && (
          <div className="mt-3 flex flex-wrap items-end gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Latest result</p>
              <p className="font-mono text-3xl font-bold text-white">|{shotsSeen[0]}⟩</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Last {shotsSeen.length} measurement{shotsSeen.length > 1 ? "s" : ""}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {shotsSeen.map((k, i) => (
                  <span key={i} className={`px-1.5 py-0.5 font-mono text-[10px] ${i === 0 ? "bg-blue-600 text-white" : "bg-white/5 text-slate-400"}`}>{k}</span>
                ))}
              </div>
              <p className="mt-1.5 font-mono text-[10px] text-slate-500">
                {tally.map(([k, n]) => `${k}: ${n}`).join(" · ")}
              </p>
            </div>
          </div>
        )}
      </div>

      {run && (
        <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <Stat label="Backend" value={run.backend} />
          <Stat label="Shots" value={run.shots.toLocaleString()} />
          {comparison && (
            <Stat
              label="Hellinger fidelity"
              value={comparison.hellinger.toFixed(4)}
              hint="(Σ√(p·q))² between the exact distribution and the sampled counts. 1 = identical."
              tone={comparison.hellinger > 0.98 ? "good" : "warn"}
            />
          )}
          {comparison && <Stat label="Total variation" value={comparison.tvd.toFixed(4)} hint="½ Σ |p − q|" />}
          {run.executionTimeMs !== undefined && <Stat label="Time" value={`${run.executionTimeMs.toFixed(0)} ms`} />}
          {run.status && <Stat label="Status" value={run.status} tone="good" />}
          {run.device && <Stat label="Device" value={<span className="break-all text-[11px]">{run.device}</span>} />}
          {run.jobId && <Stat label="Job ID" value={<span className="break-all text-[11px]">{run.jobId}</span>} />}
          {backendAgreement !== null && (
            <Stat
              label="Statevector agreement"
              value={backendAgreement.toFixed(6)}
              hint="|⟨ψ_engine|ψ_QuantumLearn⟩|²: 1 means the cloud engine computed exactly the same state as this page."
              tone={backendAgreement > 0.999999 ? "good" : "warn"}
            />
          )}
        </div>
      )}
      {run?.qasm && (
        <div className="mb-4">
          <SmallButton onClick={() => setShowQasm(!showQasm)}>{showQasm ? "Hide" : "Show"} the OpenQASM 3 sent to {run.backend}</SmallButton>
          {showQasm && <pre className="mt-2 max-h-72 overflow-auto bg-[#050b14] p-3 font-mono text-[11px] leading-5 text-slate-300">{run.qasm}</pre>}
        </div>
      )}
      {run?.note && <p className="mb-3 text-[11px] text-amber-200/80">{run.note}</p>}

      {!live && <p className="text-xs text-slate-500">Fix the issues in the circuit to see results.</p>}

      <div className="space-y-1">
        {visible.map((key) => {
          const p = ideal[key] ?? 0;
          const m = measured?.[key];
          const count = measuredCounts?.[key];
          return (
            <div key={key} className="grid grid-cols-[minmax(56px,auto)_1fr_auto] items-center gap-3">
              <span className="font-mono text-xs text-slate-300">|{key}⟩</span>
              <div className="relative h-5 bg-white/[0.04]">
                <div className="absolute inset-y-0 left-0 bg-blue-500/80" style={{ width: `${(p / max) * 100}%` }} />
                {m !== undefined && (
                  <div className="absolute bottom-0 left-0 h-1.5 bg-emerald-400" style={{ width: `${(m / max) * 100}%` }} />
                )}
              </div>
              <span className="w-44 text-right font-mono text-[11px] text-slate-400">
                {(p * 100).toFixed(2)}%
                {m !== undefined && (
                  <span className="text-emerald-300">
                    {" "}· {(count ?? 0).toLocaleString()} ({(m * 100).toFixed(1)}%)
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {keys.length > visible.length && (
        <button type="button" onClick={() => setShowAll(true)} className="mt-2 text-[11px] text-blue-300">
          Show all {keys.length} outcomes
        </button>
      )}

      <div className="mt-3 flex flex-wrap gap-4 text-[10px] text-slate-500">
        <span className="flex items-center gap-1.5"><span className="h-2 w-3 bg-blue-500/80" /> exact probability</span>
        {run && <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 bg-emerald-400" /> measured counts out of {run.shots.toLocaleString()} shots</span>}
        {live?.approximate && <span className="text-amber-300">Estimated (sampled branches or trajectories)</span>}
      </div>

      {classical.length > 0 && (
        <div className="mt-5">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            Classical bits {measuredQubits.map((q) => `c${q}`).join(" ")} (recorded by M gates)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {classical.map(([bits, p]) => (
              <span key={bits} className="bg-[#0f1a2b] px-2 py-1 font-mono text-[11px] text-slate-300">
                c={bits} <span className="text-slate-500">{(p * 100).toFixed(1)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
