"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Cloud, Cpu, X } from "lucide-react";

import { QUANTUM_BACKENDS } from "@/lib/quantum/backends";
import type { QuantumBackend } from "@/lib/quantum/backends/types";

type Capability = { label: string; ok: boolean };

const CAPABILITIES: Record<QuantumBackend, { where: string; caps: Capability[] }> = {
  local: {
    where: "In this web page",
    caps: [
      { label: "No sign-in", ok: true },
      { label: "Noise", ok: true },
      { label: "Mid-circuit measurement & conditions", ok: true },
      { label: "Instant", ok: true },
    ],
  },
  "qiskit-aer": {
    where: "Cloud · IBM Qiskit",
    caps: [
      { label: "Sign-in needed", ok: false },
      { label: "Noise (exact up to 12 qubits)", ok: true },
      { label: "Mid-circuit measurement & conditions", ok: true },
    ],
  },
  cirq: {
    where: "Cloud · Google Cirq",
    caps: [
      { label: "Sign-in needed", ok: false },
      { label: "Noise (best up to 8 qubits)", ok: true },
      { label: "Mid-circuit measurement & conditions", ok: true },
    ],
  },
  pennylane: {
    where: "Cloud · Xanadu PennyLane",
    caps: [
      { label: "Sign-in needed", ok: false },
      { label: "Noise (best up to 8 qubits)", ok: true },
      { label: "Mid-circuit measurement & conditions", ok: true },
    ],
  },
  qbraid: {
    where: "Cloud · qBraid QIR",
    caps: [
      { label: "Sign-in needed", ok: false },
      { label: "No noise", ok: false },
      { label: "Measurements only at the end", ok: false },
    ],
  },
};

export default function EnginePicker({ backend, onChange }: { backend: QuantumBackend; onChange: (backend: QuantumBackend) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = QUANTUM_BACKENDS.find((b) => b.id === backend);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex items-center gap-2 bg-[#0f1a2b] px-3 py-1.5 text-[11px] text-slate-400 hover:bg-[#13213a]"
      >
        {backend === "local" ? <Cpu size={13} /> : <Cloud size={13} />}
        Engine
        <span className="text-xs font-semibold text-white">{current?.name}</span>
        <ChevronDown size={13} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-40 mt-1 w-[min(92vw,420px)] bg-[#0a1220] p-2 shadow-2xl" role="listbox" aria-label="Simulation engine">
          <div className="mb-1 flex items-center justify-between px-2 py-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Choose where the circuit runs</p>
            <button type="button" onClick={() => setOpen(false)} className="p-1 text-slate-500 hover:text-white" aria-label="Close">
              <X size={13} />
            </button>
          </div>
          {QUANTUM_BACKENDS.map((b) => {
            const info = CAPABILITIES[b.id];
            const active = b.id === backend;
            return (
              <button
                key={b.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(b.id);
                  setOpen(false);
                }}
                className={`mb-1 block w-full p-3 text-left transition ${active ? "bg-blue-600/20" : "bg-[#0f1a2b] hover:bg-[#13213a]"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-white">
                    {b.id === "local" ? <Cpu size={14} className="text-blue-300" /> : <Cloud size={14} className="text-slate-400" />}
                    {b.name}
                  </span>
                  {active && <Check size={14} className="text-blue-300" />}
                </div>
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">{info.where}</p>
                <p className="mt-1 text-[11px] leading-4 text-slate-400">{b.description}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {info.caps.map((cap) => (
                    <span key={cap.label} className={`px-1.5 py-0.5 text-[10px] ${cap.ok ? "bg-emerald-500/10 text-emerald-200" : "bg-white/5 text-slate-400"}`}>
                      {cap.label}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
