"use client";

import type { ReactNode } from "react";

export function PanelTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">{eyebrow}</p>}
        <h3 className="mt-0.5 text-sm font-semibold text-white">{title}</h3>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone = "default" }: { label: string; value: ReactNode; hint?: string; tone?: "default" | "good" | "warn" }) {
  const color = tone === "good" ? "text-emerald-300" : tone === "warn" ? "text-amber-300" : "text-white";
  return (
    <div className="bg-[#0f1a2b] px-3 py-2" title={hint}>
      <p className="text-[10px] uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-0.5 font-mono text-sm ${color}`}>{value}</p>
    </div>
  );
}

export function SmallButton({
  children,
  onClick,
  active,
  disabled,
  title,
  tone = "default",
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  tone?: "default" | "primary" | "danger";
}) {
  const base =
    tone === "primary"
      ? "bg-blue-600 text-white hover:bg-blue-500"
      : tone === "danger"
        ? "bg-red-500/15 text-red-200 hover:bg-red-500/25"
        : active
          ? "bg-blue-600/30 text-blue-100"
          : "bg-[#13213a] text-slate-200 hover:bg-[#1a2c4c]";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${base}`}
    >
      {children}
    </button>
  );
}

/** Minimal responsive line chart (inline SVG). */
export function LineChart({
  series,
  height = 180,
  xLabel,
  yLabel,
  reference,
}: {
  series: Array<{ points: Array<[number, number]>; color: string; label: string }>;
  height?: number;
  xLabel?: string;
  yLabel?: string;
  reference?: { value: number; label: string };
}) {
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) {
    return <div className="flex items-center justify-center bg-[#0b1424] text-xs text-slate-500" style={{ height }}>No data yet</div>;
  }

  const width = 600;
  const pad = { l: 52, r: 12, t: 10, b: 28 };
  const xs = all.map((p) => p[0]);
  const ys = [...all.map((p) => p[1]), ...(reference ? [reference.value] : [])];
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  let yMin = Math.min(...ys);
  let yMax = Math.max(...ys);
  if (yMax - yMin < 1e-9) {
    yMin -= 0.5;
    yMax += 0.5;
  }
  const margin = (yMax - yMin) * 0.08;
  yMin -= margin;
  yMax += margin;

  const X = (x: number) => pad.l + ((x - xMin) / (xMax - xMin || 1)) * (width - pad.l - pad.r);
  const Y = (y: number) => pad.t + (1 - (y - yMin) / (yMax - yMin)) * (height - pad.t - pad.b);
  const ticks = [yMin + margin, (yMin + yMax) / 2, yMax - margin];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full bg-[#0b1424]" role="img" aria-label={`${yLabel ?? "value"} versus ${xLabel ?? "x"}`}>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={pad.l} x2={width - pad.r} y1={Y(tick)} y2={Y(tick)} stroke="rgba(148,163,184,0.12)" />
          <text x={pad.l - 6} y={Y(tick) + 3} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
            {Math.abs(tick) >= 100 ? tick.toFixed(0) : tick.toFixed(3)}
          </text>
        </g>
      ))}
      {reference && (
        <g>
          <line x1={pad.l} x2={width - pad.r} y1={Y(reference.value)} y2={Y(reference.value)} stroke="#34d399" strokeDasharray="4 4" />
          <text x={width - pad.r - 4} y={Y(reference.value) - 4} textAnchor="end" className="fill-emerald-300 text-[10px]">{reference.label}</text>
        </g>
      )}
      {series.map((s) => (
        <polyline
          key={s.label}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          points={s.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}
        />
      ))}
      {xLabel && <text x={(width + pad.l) / 2} y={height - 6} textAnchor="middle" className="fill-slate-500 text-[10px]">{xLabel}</text>}
    </svg>
  );
}

/** Hue for a complex phase (−π..π). */
export function phaseColor(re: number, im: number): string {
  const angle = Math.atan2(im, re);
  const hue = ((angle * 180) / Math.PI + 360) % 360;
  return `hsl(${hue}, 85%, 60%)`;
}
