"use client";

import { useMemo, useState } from "react";

import type { PrimitiveOp } from "@/lib/quantum/types";
import { circuitUnitary, MAX_UNITARY_QUBITS } from "@/lib/quantum/analysis";
import { formatComplex } from "@/lib/quantum/simulator";

import { PanelTitle, SmallButton, phaseColor } from "../ui";

export default function UnitaryPanel({ qubits, flat }: { qubits: number; flat: PrimitiveOp[] | null }) {
  const [numbers, setNumbers] = useState(qubits <= 2);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);

  const matrix = useMemo(() => (flat ? circuitUnitary(qubits, flat) : null), [qubits, flat]);

  if (qubits > MAX_UNITARY_QUBITS) {
    return <p className="text-xs text-slate-500">The unitary view supports up to {MAX_UNITARY_QUBITS} qubits (a {2 ** MAX_UNITARY_QUBITS}×{2 ** MAX_UNITARY_QUBITS} matrix).</p>;
  }
  if (!flat) return <p className="text-xs text-slate-500">Fix the issues in the circuit to see its unitary.</p>;
  if (!matrix) {
    return <p className="text-xs text-slate-500">Measurements, resets and classical conditions are not unitary. Remove them (or step to a column before them) to see the matrix.</p>;
  }

  const dim = matrix.length;
  const cell = Math.max(8, Math.min(numbers ? 92 : 40, Math.floor(560 / dim)));
  const labels = Array.from({ length: dim }, (_, i) => i.toString(2).padStart(qubits, "0"));
  const entry = hover ? matrix[hover.r][hover.c] : null;

  return (
    <div>
      <PanelTitle eyebrow="Linear algebra" title={`Circuit unitary U (${dim}×${dim})`}>
        {dim <= 8 && <SmallButton active={numbers} onClick={() => setNumbers(!numbers)}>Show numbers</SmallButton>}
      </PanelTitle>
      <p className="mb-3 text-[11px] leading-4 text-slate-500">
        Column k is the output state for input |k⟩. Brightness is |U<sub>rc</sub>|, colour is the phase.
        {entry && hover && (
          <span className="ml-2 font-mono text-slate-300">
            ⟨{labels[hover.r]}|U|{labels[hover.c]}⟩ = {formatComplex(entry, 4)}
          </span>
        )}
      </p>
      <div className="overflow-auto">
        <div className="inline-grid" style={{ gridTemplateColumns: `auto repeat(${dim}, ${cell}px)` }} onMouseLeave={() => setHover(null)}>
          <span />
          {labels.map((label) => (
            <span key={`c${label}`} className="pb-1 text-center font-mono text-[9px] text-slate-500" style={{ writingMode: dim > 8 ? "vertical-rl" : undefined }}>
              {dim <= 32 ? label : ""}
            </span>
          ))}
          {matrix.map((row, r) => (
            <div key={r} className="contents">
              <span className="pr-2 text-right font-mono text-[9px] leading-none text-slate-500" style={{ lineHeight: `${cell}px` }}>
                {dim <= 32 ? labels[r] : ""}
              </span>
              {row.map((value, c) => {
                const magnitude = Math.hypot(value.re, value.im);
                return (
                  <div
                    key={c}
                    onMouseEnter={() => setHover({ r, c })}
                    className="flex items-center justify-center font-mono text-[9px] text-white"
                    style={{
                      width: cell,
                      height: cell,
                      background: magnitude > 1e-9 ? phaseColor(value.re, value.im) : "#0b1424",
                      opacity: magnitude > 1e-9 ? 0.25 + 0.75 * magnitude : 1,
                      boxShadow: hover?.r === r && hover?.c === c ? "inset 0 0 0 2px white" : undefined,
                    }}
                  >
                    {numbers && magnitude > 1e-9 ? formatComplex(value, 2) : ""}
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
