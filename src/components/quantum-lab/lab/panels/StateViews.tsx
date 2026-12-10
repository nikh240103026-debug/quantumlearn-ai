"use client";

import { useMemo, useRef, useState, type PointerEvent } from "react";

import type { EngineResult } from "@/lib/quantum/engine";
import { densityMatrix, MAX_DENSITY_VIEW_QUBITS, pairEntanglement, qspherePoints } from "@/lib/quantum/analysis";
import { formatAngle } from "@/lib/quantum/expr";

import { PanelTitle, SmallButton, phaseColor } from "../ui";

type View = { yaw: number; pitch: number };
const round = (v: number) => Math.round(v * 100) / 100;

function project(x: number, y: number, z: number, view: View, r: number, c: number) {
  const cy = Math.cos(view.yaw);
  const sy = Math.sin(view.yaw);
  const x1 = x * cy - y * sy;
  const y1 = x * sy + y * cy;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  return { x: round(c + x1 * r), y: round(c - (y1 * sp + z * cp) * r), depth: y1 * cp - z * sp };
}

/* ------------------------------------------------------------------ */
/* Q-sphere                                                            */
/* ------------------------------------------------------------------ */

export function QSphere({ amplitudes, qubits }: { amplitudes: Array<{ re: number; im: number }>; qubits: number }) {
  const [view, setView] = useState<View>({ yaw: -0.5, pitch: 0.3 });
  const last = useRef<{ x: number; y: number } | null>(null);
  const size = 340;
  const r = size * 0.38;
  const c = size / 2;

  const points = useMemo(
    () =>
      qspherePoints(amplitudes, qubits)
        .filter((p) => p.probability > 1e-6)
        .map((p) => ({ ...p, screen: project(p.x, p.y, p.z, view, r, c) }))
        .sort((a, b) => b.screen.depth - a.screen.depth),
    [amplitudes, qubits, view, r, c],
  );

  const ring = (fn: (t: number) => [number, number, number]) =>
    Array.from({ length: 73 }, (_, k) => {
      const [x, y, z] = fn((k / 72) * 2 * Math.PI);
      const p = project(x, y, z, view, r, c);
      return `${p.x},${p.y}`;
    }).join(" ");

  const onDown = (event: PointerEvent<SVGSVGElement>) => {
    last.current = { x: event.clientX, y: event.clientY };
    (event.target as Element).setPointerCapture?.(event.pointerId);
  };
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!last.current) return;
    const dx = event.clientX - last.current.x;
    const dy = event.clientY - last.current.y;
    last.current = { x: event.clientX, y: event.clientY };
    setView((v) => ({ yaw: v.yaw + dx * 0.01, pitch: Math.max(-1.4, Math.min(1.4, v.pitch + dy * 0.01)) }));
  };

  return (
    <div className="flex flex-wrap items-start gap-4">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[340px] touch-none bg-[#0b1424]"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={() => (last.current = null)}
        onPointerLeave={() => (last.current = null)}
        role="img"
        aria-label="Q-sphere of the state"
        style={{ cursor: "grab" }}
      >
        <circle cx={c} cy={c} r={r} fill="rgba(59,130,246,0.05)" />
        <polyline points={ring((t) => [Math.cos(t), Math.sin(t), 0])} fill="none" stroke="#475569" strokeWidth={1} />
        <polyline points={ring((t) => [Math.cos(t), 0, Math.sin(t)])} fill="none" stroke="#334155" strokeWidth={1} />
        {points.map((p) => {
          const radius = 3 + 14 * Math.sqrt(p.probability);
          return (
            <g key={p.index}>
              <line x1={c} y1={c} x2={p.screen.x} y2={p.screen.y} stroke={phaseColor(Math.cos(p.phase), Math.sin(p.phase))} strokeWidth={1.5} opacity={0.6} />
              <circle cx={p.screen.x} cy={p.screen.y} r={radius} fill={phaseColor(Math.cos(p.phase), Math.sin(p.phase))} opacity={p.screen.depth > 0 ? 0.55 : 0.95}>
                <title>{`|${p.label}⟩  P = ${(p.probability * 100).toFixed(2)}%  phase ${formatAngle(p.phase)}`}</title>
              </circle>
              {p.probability > 0.04 && (
                <text x={p.screen.x + radius + 3} y={p.screen.y + 3} className="fill-slate-200 font-mono text-[10px]">
                  |{p.label}⟩
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="max-w-xs text-[11px] leading-5 text-slate-400">
        <p>Each dot is a basis state. Its height on the sphere is the number of 1s (|00…0⟩ at the top, |11…1⟩ at the bottom), its size the probability and its colour the phase.</p>
        <p className="mt-2">Drag to rotate. Superpositions of states with the same number of 1s sit on the same circle.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Density matrix                                                      */
/* ------------------------------------------------------------------ */

export function DensityMatrixView({ live }: { live: EngineResult }) {
  const [numbers, setNumbers] = useState(live.qubits <= 2);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const rho = useMemo(() => densityMatrix(live), [live]);

  if (!rho) return <p className="text-xs text-slate-500">The density matrix view supports up to {MAX_DENSITY_VIEW_QUBITS} qubits.</p>;

  const dim = rho.dim;
  const labels = Array.from({ length: dim }, (_, i) => i.toString(2).padStart(live.qubits, "0"));
  let max = 0;
  for (let i = 0; i < dim * dim; i++) max = Math.max(max, Math.hypot(rho.re[i], rho.im[i]));
  const cell = Math.max(8, Math.min(numbers ? 80 : 40, Math.floor(560 / dim)));
  const entry = hover ? [rho.re[hover.r * dim + hover.c], rho.im[hover.r * dim + hover.c]] : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {dim <= 8 && <SmallButton active={numbers} onClick={() => setNumbers(!numbers)}>Show numbers</SmallButton>}
        <p className="text-[11px] text-slate-500">
          Diagonal = populations, off-diagonal = coherences. Noise and entanglement with other qubits fade the off-diagonal.
          {entry && hover && (
            <span className="ml-2 font-mono text-slate-300">
              ρ[{labels[hover.r]},{labels[hover.c]}] = {entry[0].toFixed(4)} {entry[1] < 0 ? "−" : "+"} {Math.abs(entry[1]).toFixed(4)}i
            </span>
          )}
        </p>
      </div>
      <div className="overflow-auto">
        <div className="inline-grid" style={{ gridTemplateColumns: `auto repeat(${dim}, ${cell}px)` }} onMouseLeave={() => setHover(null)}>
          <span />
          {labels.map((label) => (
            <span key={`c${label}`} className="pb-1 text-center font-mono text-[9px] text-slate-500">{dim <= 16 ? label : ""}</span>
          ))}
          {Array.from({ length: dim }, (_, r) => (
            <div key={r} className="contents">
              <span className="pr-2 text-right font-mono text-[9px] text-slate-500" style={{ lineHeight: `${cell}px` }}>{dim <= 16 ? labels[r] : ""}</span>
              {Array.from({ length: dim }, (_, c) => {
                const re = rho.re[r * dim + c];
                const im = rho.im[r * dim + c];
                const magnitude = Math.hypot(re, im);
                return (
                  <div
                    key={c}
                    onMouseEnter={() => setHover({ r, c })}
                    className="flex items-center justify-center font-mono text-[9px] text-white"
                    style={{
                      width: cell,
                      height: cell,
                      background: magnitude > 1e-9 ? phaseColor(re, im) : "var(--ql-lab-cell, #0b1424)",
                      opacity: magnitude > 1e-9 ? 0.2 + 0.8 * (magnitude / (max || 1)) : 1,
                      boxShadow: hover?.r === r && hover?.c === c ? "inset 0 0 0 2px white" : undefined,
                    }}
                  >
                    {numbers && magnitude > 1e-6 ? (Math.abs(im) < 1e-6 ? re.toFixed(2) : `${re.toFixed(2)}${im < 0 ? "−" : "+"}${Math.abs(im).toFixed(2)}i`) : ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pairwise entanglement                                               */
/* ------------------------------------------------------------------ */

export function EntanglementPanel({ live }: { live: EngineResult | null }) {
  const [measure, setMeasure] = useState<"concurrence" | "mutualInformation">("concurrence");
  const pairs = useMemo(() => (live && live.qubits >= 2 ? pairEntanglement(live) : []), [live]);

  if (!live) return <p className="text-xs text-slate-500">Fix the issues in the circuit to see entanglement.</p>;
  if (live.qubits < 2) return <p className="text-xs text-slate-500">Entanglement needs at least two qubits.</p>;

  const n = live.qubits;
  const max = measure === "concurrence" ? 1 : 2;
  const value = (a: number, b: number) => {
    const p = pairs.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    return p ? p[measure] : 0;
  };
  const top = [...pairs].sort((a, b) => b[measure] - a[measure]).slice(0, 5).filter((p) => p[measure] > 1e-6);
  const cell = Math.min(48, Math.floor(420 / n));

  return (
    <div>
      <PanelTitle eyebrow="Correlations" title="Entanglement between qubit pairs">
        <SmallButton active={measure === "concurrence"} onClick={() => setMeasure("concurrence")}>Concurrence</SmallButton>
        <SmallButton active={measure === "mutualInformation"} onClick={() => setMeasure("mutualInformation")}>Mutual information</SmallButton>
      </PanelTitle>
      <p className="mb-4 max-w-2xl text-[11px] leading-5 text-slate-400">
        {measure === "concurrence"
          ? "Concurrence measures true quantum entanglement between two qubits (0 = none, 1 = a full Bell pair), after tracing out all the others."
          : "Mutual information I(a:b) = S(a) + S(b) − S(ab) counts all correlations, classical and quantum, in bits (0 to 2). GHZ pairs have I = 1 but no concurrence."}
      </p>
      <div className="flex flex-wrap items-start gap-6">
        <div className="inline-grid" style={{ gridTemplateColumns: `auto repeat(${n}, ${cell}px)` }}>
          <span />
          {Array.from({ length: n }, (_, q) => (
            <span key={`h${q}`} className="pb-1 text-center font-mono text-[10px] text-slate-500">q{q}</span>
          ))}
          {Array.from({ length: n }, (_, a) => (
            <div key={a} className="contents">
              <span className="pr-2 text-right font-mono text-[10px] text-slate-500" style={{ lineHeight: `${cell}px` }}>q{a}</span>
              {Array.from({ length: n }, (_, b) => {
                const v = a === b ? null : value(a, b);
                return (
                  <div
                    key={b}
                    title={v === null ? "" : `q${a}–q${b}: ${v.toFixed(4)}`}
                    className="flex items-center justify-center font-mono text-[9px] text-white"
                    style={{ width: cell, height: cell, background: v === null ? "var(--ql-lab-cell, #0b1424)" : `rgba(167,139,250,${0.08 + 0.92 * (v / max)})` }}
                  >
                    {v !== null && cell >= 36 ? v.toFixed(2) : ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="min-w-[200px] text-[11px]">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Strongest pairs</p>
          {top.length === 0 ? (
            <p className="text-slate-500">No correlated pairs: every pair is in a product state.</p>
          ) : (
            top.map((p) => (
              <p key={`${p.a}-${p.b}`} className="font-mono text-slate-300">
                q{p.a}–q{p.b}: C = {p.concurrence.toFixed(3)}, I = {p.mutualInformation.toFixed(3)} bits
              </p>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* State tab: amplitudes, Q-sphere, density matrix                     */
/* ------------------------------------------------------------------ */

export function StateTab({ live, children }: { live: EngineResult | null; children: React.ReactNode }) {
  const [view, setView] = useState<"amplitudes" | "qsphere" | "density">("amplitudes");

  const amplitudes = useMemo(() => {
    if (!live || live.mode !== "vector") return null;
    const branch = [...live.branches].sort((a, b) => b.weight - a.weight)[0];
    return Array.from(branch.re, (re, i) => ({ re, im: branch.im[i] }));
  }, [live]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1">
        {([
          ["amplitudes", "Amplitudes"],
          ["qsphere", "Q-sphere"],
          ["density", "Density matrix ρ"],
        ] as const).map(([id, label]) => (
          <SmallButton key={id} active={view === id} onClick={() => setView(id)}>{label}</SmallButton>
        ))}
      </div>
      {view === "amplitudes" && children}
      {view === "qsphere" &&
        (amplitudes && live ? (
          <>
            {live.branches.length > 1 && (
              <p className="mb-2 text-[11px] text-amber-200/80">Mid-circuit measurements split the state; showing the most likely branch.</p>
            )}
            <QSphere amplitudes={amplitudes} qubits={live.qubits} />
          </>
        ) : (
          <p className="text-xs text-slate-500">The Q-sphere shows pure states. With noise the state is mixed: use the density matrix view.</p>
        ))}
      {view === "density" && (live ? <DensityMatrixView live={live} /> : <p className="text-xs text-slate-500">Fix the issues in the circuit first.</p>)}
    </div>
  );
}
