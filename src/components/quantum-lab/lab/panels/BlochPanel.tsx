"use client";

import { useRef, useState, type PointerEvent } from "react";

import type { QubitReport, BlochVector } from "@/lib/quantum/analysis";

import { PanelTitle, SmallButton } from "../ui";

type View = { yaw: number; pitch: number };

function project(v: BlochVector, view: View, r: number, c: number) {
  // Rotate about z (yaw), then tilt about the screen x-axis (pitch).
  const cy = Math.cos(view.yaw);
  const sy = Math.sin(view.yaw);
  const x1 = v.x * cy - v.y * sy;
  const y1 = v.x * sy + v.y * cy;
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  const depth = y1 * cp - v.z * sp;
  const up = y1 * sp + v.z * cp;
  // Round so server and browser render identical SVG (Math.cos can differ in the last digits).
  const round = (value: number) => Math.round(value * 100) / 100;
  return { x: round(c + x1 * r), y: round(c - up * r), depth };
}

function circlePoints(fn: (t: number) => BlochVector, view: View, r: number, c: number) {
  const pts: Array<{ x: number; y: number; depth: number }> = [];
  for (let k = 0; k <= 72; k++) pts.push(project(fn((k / 72) * 2 * Math.PI), view, r, c));
  return pts;
}

function Path({ points, color, width = 1 }: { points: Array<{ x: number; y: number; depth: number }>; color: string; width?: number }) {
  // Draw back half dashed, front half solid.
  const segments: Array<{ d: string; front: boolean }> = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    segments.push({ d: `M${a.x},${a.y}L${b.x},${b.y}`, front: (a.depth + b.depth) / 2 <= 0 });
  }
  return (
    <g>
      {segments.map((s, i) => (
        <path key={i} d={s.d} stroke={color} strokeWidth={width} opacity={s.front ? 0.9 : 0.3} strokeDasharray={s.front ? undefined : "2 3"} fill="none" />
      ))}
    </g>
  );
}

export function BlochSphere3D({ report, view, size = 190, onDrag, compact = false }: { report: QubitReport; view: View; size?: number; onDrag?: (dx: number, dy: number) => void; compact?: boolean }) {
  const r = size * 0.36;
  const c = size / 2;
  const last = useRef<{ x: number; y: number } | null>(null);
  const tip = project(report.bloch, view, r, c);
  const origin = { x: c, y: c };
  const axes: Array<[BlochVector, string]> = [
    [{ x: 0, y: 0, z: 1.18 }, "|0⟩"],
    [{ x: 0, y: 0, z: -1.18 }, "|1⟩"],
    [{ x: 1.25, y: 0, z: 0 }, "+x"],
    [{ x: 0, y: 1.25, z: 0 }, "+y"],
  ];

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    last.current = { x: event.clientX, y: event.clientY };
    (event.target as Element).setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!last.current || !onDrag) return;
    onDrag(event.clientX - last.current.x, event.clientY - last.current.y);
    last.current = { x: event.clientX, y: event.clientY };
  };

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      className="touch-none"
      style={{ cursor: onDrag ? "grab" : "default" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (last.current = null)}
      onPointerLeave={() => (last.current = null)}
      role="img"
      aria-label={`Bloch vector of qubit ${report.qubit}: x ${report.bloch.x.toFixed(2)}, y ${report.bloch.y.toFixed(2)}, z ${report.bloch.z.toFixed(2)}`}
    >
      <circle cx={c} cy={c} r={r} fill="rgba(59,130,246,0.06)" />
      <Path points={circlePoints((t) => ({ x: Math.cos(t), y: Math.sin(t), z: 0 }), view, r, c)} color="#64748b" />
      <Path points={circlePoints((t) => ({ x: Math.cos(t), y: 0, z: Math.sin(t) }), view, r, c)} color="#475569" />
      <Path points={circlePoints((t) => ({ x: 0, y: Math.cos(t), z: Math.sin(t) }), view, r, c)} color="#475569" />
      {!compact && axes.map(([v, label]) => {
        const p = project(v, view, r, c);
        return (
          <text key={label} x={p.x} y={p.y + 3} textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
            {label}
          </text>
        );
      })}
      <line x1={origin.x} y1={origin.y} x2={tip.x} y2={tip.y} stroke="#60a5fa" strokeWidth={compact ? 2 : 3} strokeLinecap="round" />
      <circle cx={tip.x} cy={tip.y} r={compact ? 3 : 5} fill={report.length > 0.99 ? "#60a5fa" : "#a78bfa"} />
    </svg>
  );
}

export default function BlochPanel({ reports }: { reports: QubitReport[] }) {
  const [view, setView] = useState<View>({ yaw: -0.6, pitch: 0.35 });

  const drag = (dx: number, dy: number) =>
    setView((current) => ({
      yaw: current.yaw + dx * 0.01,
      pitch: Math.max(-1.4, Math.min(1.4, current.pitch + dy * 0.01)),
    }));

  if (!reports.length) return <p className="text-xs text-slate-500">Fix the issues in the circuit to see the Bloch spheres.</p>;

  return (
    <div>
      <PanelTitle eyebrow="Visualisation" title="Bloch sphere of every qubit">
        <SmallButton onClick={() => setView({ yaw: -0.6, pitch: 0.35 })}>Reset view</SmallButton>
        <SmallButton onClick={() => setView({ yaw: 0, pitch: 0 })}>Front</SmallButton>
        <SmallButton onClick={() => setView({ yaw: 0, pitch: 1.4 })}>Top</SmallButton>
      </PanelTitle>
      <p className="mb-4 text-[11px] leading-4 text-slate-500">
        Drag a sphere to rotate the view. Each vector is the qubit&apos;s reduced state. Inside the sphere (violet tip) means
        the qubit is entangled with others or mixed by noise; its length is |r| and its entropy is shown below.
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
        {reports.map((report) => (
          <div key={report.qubit} className="flex flex-col items-center bg-[#0b1424] p-3">
            <p className="self-start font-mono text-xs text-slate-300">q{report.qubit}</p>
            <BlochSphere3D report={report} view={view} onDrag={drag} />
            <div className="grid w-full grid-cols-3 gap-1 font-mono text-[10px] text-slate-400">
              <span>x {report.bloch.x.toFixed(3)}</span>
              <span>y {report.bloch.y.toFixed(3)}</span>
              <span>z {report.bloch.z.toFixed(3)}</span>
              <span>|r| {report.length.toFixed(3)}</span>
              <span>P1 {report.probabilityOne.toFixed(3)}</span>
              <span className={report.entropy > 0.01 ? "text-violet-300" : ""}>S {report.entropy.toFixed(3)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
