"use client";

import { useMemo, useState } from "react";

import type { EngineResult } from "@/lib/quantum/engine";
import { formatAngle } from "@/lib/quantum/expr";

import { PanelTitle, SmallButton, Stat, phaseColor } from "../ui";

type Props = { live: EngineResult | null; purity: number };

export default function StatePanel({ live, purity }: Props) {
  const [branchIndex, setBranchIndex] = useState(0);
  const [hideSmall, setHideSmall] = useState(true);
  const [digits, setDigits] = useState(4);

  const branches = useMemo(() => (live ? [...live.branches].sort((a, b) => b.weight - a.weight) : []), [live]);
  const branch = branches[Math.min(branchIndex, branches.length - 1)];

  if (!live || !branch) return <p className="text-xs text-slate-500">Fix the issues in the circuit to see the state.</p>;

  const n = live.qubits;
  const dim = 1 << n;

  if (live.mode !== "vector") {
    // Mixed state: show the density-matrix diagonal and coherence magnitude.
    return (
      <div>
        <PanelTitle eyebrow="Quantum state" title="Mixed state (noise)" />
        <div className="mb-4 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <Stat label="Purity Tr(ρ²)" value={purity.toFixed(4)} tone={purity > 0.99 ? "good" : "warn"} />
          <Stat label="Simulation" value={live.mode === "density" ? "density matrix" : "trajectories"} />
        </div>
        <p className="text-xs leading-5 text-slate-400">
          With noise the register is a mixture, not a single state vector, so amplitudes are undefined. The Outcomes tab
          shows its populations, the Bloch tab shows each qubit&apos;s reduced state, and the purity above measures how mixed
          it is (1 = pure, 1/2ⁿ = maximally mixed).
        </p>
      </div>
    );
  }

  const rows = Array.from({ length: dim }, (_, i) => {
    const re = branch.re[i];
    const im = branch.im[i];
    return { i, re, im, p: re * re + im * im };
  }).filter((row) => !hideSmall || row.p > 1e-8);

  const format = (value: number) => (Math.abs(value) < 10 ** -(digits + 1) ? "0" : value.toFixed(digits));

  return (
    <div>
      <PanelTitle eyebrow="Quantum state" title={live.collapsed ? "State after mid-circuit measurement" : "State vector |ψ⟩"}>
        <SmallButton active={hideSmall} onClick={() => setHideSmall(!hideSmall)}>Hide zeros</SmallButton>
        <SmallButton onClick={() => setDigits(digits === 4 ? 8 : 4)}>{digits} digits</SmallButton>
      </PanelTitle>

      {branches.length > 1 && (
        <div className="mb-4 bg-[#0f1a2b] p-3">
          <p className="text-[11px] leading-4 text-slate-400">
            Measurements split the run into {branches.length} branches. Each is a possible post-measurement state with the
            probability shown; the Outcomes tab averages over all of them.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {branches.slice(0, 32).map((b, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setBranchIndex(index)}
                className={`px-2 py-1 font-mono text-[10px] ${index === branchIndex ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-300"}`}
              >
                c={Array.from(b.bits).join("")} · {(b.weight * 100).toFixed(1)}%
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-slate-500">
              <th className="py-1.5 pr-3 font-medium">Basis</th>
              <th className="py-1.5 pr-3 font-medium">Amplitude</th>
              <th className="py-1.5 pr-3 font-medium">|a|²</th>
              <th className="py-1.5 pr-3 font-medium">Phase</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 512).map((row) => (
              <tr key={row.i} className="odd:bg-white/[0.02]">
                <td className="py-1 pr-3 font-mono text-xs text-slate-300">|{row.i.toString(2).padStart(n, "0")}⟩</td>
                <td className="py-1 pr-3 font-mono text-xs text-slate-200">
                  {format(row.re)} {row.im < 0 ? "−" : "+"} {format(Math.abs(row.im))}i
                </td>
                <td className="py-1 pr-3">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 bg-white/[0.06]">
                      <div className="h-full bg-blue-500" style={{ width: `${row.p * 100}%` }} />
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">{row.p.toFixed(digits)}</span>
                  </div>
                </td>
                <td className="py-1 pr-3">
                  {row.p > 1e-10 && (
                    <span className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                      <span className="h-3 w-3 rounded-full" style={{ background: phaseColor(row.re, row.im) }} />
                      {formatAngle(Math.atan2(row.im, row.re))}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 512 && <p className="mt-2 text-[11px] text-slate-500">Showing 512 of {rows.length} amplitudes.</p>}
      </div>
      <p className="mt-3 text-[10px] leading-4 text-slate-500">
        Qubit 0 is the leftmost bit. Colours show the phase of each amplitude; a global phase (the same on every row) has no physical effect.
      </p>
    </div>
  );
}
