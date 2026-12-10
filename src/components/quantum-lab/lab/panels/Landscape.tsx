"use client";

import { useEffect, useRef, useState } from "react";

import type { CircuitDocument } from "@/lib/quantum/types";
import { flattenCircuit } from "@/lib/quantum/circuit";
import { simulate } from "@/lib/quantum/engine";
import { expectation, type PauliTerm } from "@/lib/quantum/analysis";
import { formatAngle } from "@/lib/quantum/expr";

import { SmallButton } from "../ui";

const GRID = 25;

/** Viridis-like colour ramp, t in [0, 1]. */
function ramp(t: number): string {
  const stops: Array<[number, number, number]> = [
    [68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37],
  ];
  const x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`;
}

export default function Landscape({
  doc,
  terms,
  noisy,
  onPick,
}: {
  doc: CircuitDocument;
  terms: PauliTerm[] | null;
  noisy: boolean;
  onPick: (params: Record<string, number>) => void;
}) {
  const names = Object.keys(doc.params);
  const [xName, setXName] = useState(names[0] ?? "");
  const [yName, setYName] = useState(names[1] ?? names[0] ?? "");
  const [values, setValues] = useState<number[] | null>(null);
  const [progress, setProgress] = useState(0);
  const cancel = useRef(false);

  useEffect(() => () => {
    cancel.current = true;
  }, []);

  const x = names.includes(xName) ? xName : names[0];
  const y = names.includes(yName) ? yName : names[1] ?? names[0];
  const axis = (k: number) => -Math.PI + (2 * Math.PI * k) / (GRID - 1);

  function run() {
    if (!terms || !x || !y || x === y) return;
    cancel.current = false;
    const out = new Array<number>(GRID * GRID).fill(NaN);
    let index = 0;
    setValues(out.slice());

    const tick = () => {
      const started = performance.now();
      while (index < GRID * GRID && performance.now() - started < 25) {
        const i = index % GRID;
        const j = Math.floor(index / GRID);
        const params = { ...doc.params, [x]: axis(i), [y]: axis(j) };
        try {
          out[index] = expectation(simulate(doc.qubits, flattenCircuit(doc.ops, doc.blocks, params), { noise: noisy ? doc.noise : null }), terms);
        } catch {
          out[index] = NaN;
        }
        index++;
      }
      setValues(out.slice());
      setProgress(index / (GRID * GRID));
      if (index < GRID * GRID && !cancel.current) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  if (names.length < 2) {
    return <p className="text-[11px] text-slate-500">Name at least two gate angles (e.g. gamma and beta) to draw a 2D landscape.</p>;
  }

  const finite = (values ?? []).filter((v) => Number.isFinite(v));
  const lo = finite.length ? Math.min(...finite) : 0;
  const hi = finite.length ? Math.max(...finite) : 1;
  const best = finite.length ? (values ?? []).indexOf(lo) : -1;
  const size = 300;
  const cell = size / GRID;
  const pos = (v: number) => ((v + Math.PI) / (2 * Math.PI)) * size;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <span>x</span>
        <select value={x} onChange={(event) => setXName(event.target.value)} className="bg-[#13213a] px-2 py-1 font-mono text-xs text-white outline-none" aria-label="Horizontal parameter">
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span>y</span>
        <select value={y} onChange={(event) => setYName(event.target.value)} className="bg-[#13213a] px-2 py-1 font-mono text-xs text-white outline-none" aria-label="Vertical parameter">
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <SmallButton tone="primary" onClick={run} disabled={!terms || x === y}>
          Draw {GRID}×{GRID} landscape
        </SmallButton>
        {values && progress < 1 && <span className="font-mono">{Math.round(progress * 100)}%</span>}
      </div>

      {values && (
        <div className="flex flex-wrap items-start gap-4">
          <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[320px] cursor-crosshair bg-[#0b1424]" role="img" aria-label={`⟨O⟩ as a function of ${x} and ${y}`}>
            {values.map((v, k) => {
              const i = k % GRID;
              const j = Math.floor(k / GRID);
              return (
                <rect
                  key={k}
                  x={i * cell}
                  y={size - (j + 1) * cell}
                  width={cell + 0.5}
                  height={cell + 0.5}
                  fill={Number.isFinite(v) ? ramp((v - lo) / (hi - lo || 1)) : "transparent"}
                  onClick={() => onPick({ [x]: axis(i), [y]: axis(j) })}
                >
                  <title>{`${x} = ${formatAngle(axis(i))}, ${y} = ${formatAngle(axis(j))}: ⟨O⟩ = ${Number.isFinite(v) ? v.toFixed(4) : "…"}`}</title>
                </rect>
              );
            })}
            {best >= 0 && (
              <circle cx={(best % GRID) * cell + cell / 2} cy={size - (Math.floor(best / GRID) + 0.5) * cell} r={5} fill="none" stroke="white" strokeWidth={2} />
            )}
            <circle cx={pos(doc.params[x])} cy={size - pos(doc.params[y])} r={3} fill="#f87171" />
          </svg>
          <div className="space-y-1 font-mono text-[11px] text-slate-400">
            <p>min ⟨O⟩ = {lo.toFixed(4)} (white ring)</p>
            <p>max ⟨O⟩ = {hi.toFixed(4)}</p>
            <p className="text-red-300">● current point</p>
            <div className="mt-2 h-2 w-40" style={{ background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(ramp).join(",")})` }} />
            <p className="text-[10px] text-slate-500">Both axes run from −π to π. Click a cell to jump there.</p>
          </div>
        </div>
      )}
    </div>
  );
}
