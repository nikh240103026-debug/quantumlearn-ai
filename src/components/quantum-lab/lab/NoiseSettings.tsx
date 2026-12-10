"use client";

import { X } from "lucide-react";

import type { NoiseModel } from "@/lib/quantum/types";
import { DEFAULT_NOISE } from "@/lib/quantum/circuit";
import { MAX_DENSITY_QUBITS } from "@/lib/quantum/engine";

import { LIVE_NOISE_QUBITS } from "./useSimulation";

export const NOISE_PRESETS: Array<{ name: string; description: string; noise: NoiseModel }> = [
  { name: "Superconducting (typical)", description: "≈ IBM/Google-class device: 0.1% 1q, 1% 2q, small T1/T2 and 1% readout error.", noise: DEFAULT_NOISE },
  { name: "Trapped ion", description: "Very accurate gates, slower decay, low readout error.", noise: { depolarizing1q: 0.0002, depolarizing2q: 0.003, amplitudeDamping: 0.0005, phaseDamping: 0.001, readout: 0.003 } },
  { name: "Early NISQ", description: "Noisy hardware: watch deep circuits fall apart.", noise: { depolarizing1q: 0.005, depolarizing2q: 0.04, amplitudeDamping: 0.01, phaseDamping: 0.01, readout: 0.04 } },
  { name: "Dephasing only", description: "Pure T2 decay: probabilities stay, coherence fades.", noise: { depolarizing1q: 0, depolarizing2q: 0, amplitudeDamping: 0, phaseDamping: 0.03, readout: 0 } },
];

const FIELDS: Array<{ key: keyof NoiseModel; label: string; help: string; max: number }> = [
  { key: "depolarizing1q", label: "1-qubit depolarizing", help: "After every single-qubit gate (and idle I step): ρ → (1−p)ρ + p·I/2.", max: 0.1 },
  { key: "depolarizing2q", label: "Multi-qubit depolarizing", help: "On each qubit touched by a 2+ qubit gate.", max: 0.2 },
  { key: "amplitudeDamping", label: "Amplitude damping γ (T1)", help: "Energy relaxation |1⟩ → |0⟩ per gate.", max: 0.2 },
  { key: "phaseDamping", label: "Phase damping λ (T2)", help: "Loss of phase coherence per gate.", max: 0.2 },
  { key: "readout", label: "Readout error", help: "Probability each measured bit is recorded flipped.", max: 0.2 },
];

type Props = {
  open: boolean;
  onClose: () => void;
  noise: NoiseModel | null | undefined;
  qubits: number;
  onChange: (noise: NoiseModel | null) => void;
};

export default function NoiseSettings({ open, onClose, noise, qubits, onChange }: Props) {
  if (!open) return null;
  const current = noise ?? DEFAULT_NOISE;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Noise model">
      <div className="flex max-h-full w-full max-w-xl flex-col bg-[#0a1220] sm:max-h-[86vh]">
        <div className="flex items-center justify-between bg-[#0f1a2b] px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Hardware realism</p>
            <h2 className="text-lg font-semibold text-white">Noise model</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <label className="flex items-center gap-3 bg-[#0f1a2b] p-3 text-sm text-white">
            <input type="checkbox" checked={Boolean(noise)} onChange={(event) => onChange(event.target.checked ? current : null)} className="h-4 w-4 accent-blue-500" />
            Simulate noise
          </label>

          <div className="mt-4 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {NOISE_PRESETS.map((preset) => (
              <button key={preset.name} type="button" onClick={() => onChange(preset.noise)} className="bg-[#0f1a2b] p-3 text-left hover:bg-[#13213a]">
                <span className="block text-xs font-semibold text-white">{preset.name}</span>
                <span className="mt-1 block text-[11px] leading-4 text-slate-400">{preset.description}</span>
              </button>
            ))}
          </div>

          <div className={`mt-5 space-y-4 ${noise ? "" : "pointer-events-none opacity-40"}`}>
            {FIELDS.map((field) => (
              <div key={field.key}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200">{field.label}</span>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.0005}
                    value={current[field.key]}
                    onChange={(event) => {
                      const value = event.target.valueAsNumber;
                      if (Number.isFinite(value)) onChange({ ...current, [field.key]: Math.max(0, Math.min(1, value)) });
                    }}
                    aria-label={field.label}
                    className="w-24 bg-[#13213a] px-2 py-1 text-right font-mono text-xs text-white outline-none"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={field.max}
                  step={field.max / 400}
                  value={Math.min(field.max, current[field.key])}
                  onChange={(event) => onChange({ ...current, [field.key]: Number(event.target.value) })}
                  className="mt-1 w-full accent-blue-500"
                  aria-label={`${field.label} slider`}
                />
                <p className="text-[10px] text-slate-500">{field.help}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 bg-[#0f1a2b] p-3 text-[11px] leading-5 text-slate-400">
            Up to {LIVE_NOISE_QUBITS} qubits the live view is exact (density matrix). Runs up to {MAX_DENSITY_QUBITS} qubits are exact;
            larger ones use Monte Carlo trajectories. Your circuit has {qubits} qubit{qubits > 1 ? "s" : ""}. The same model also runs on Qiskit Aer, Cirq and PennyLane; qBraid can&apos;t simulate noise.
          </div>
        </div>
      </div>
    </div>
  );
}
