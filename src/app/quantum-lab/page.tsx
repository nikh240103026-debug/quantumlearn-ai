import type { Metadata } from "next";

import QuantumLab from "@/components/quantum-lab/QuantumLab";

export const metadata: Metadata = {
  title: "Quantum Lab: circuit simulator",
  description:
    "Build quantum circuits from basic gates to Shor's algorithm, VQE and error correction. Exact simulation with noise, Bloch spheres, unitaries, OpenQASM import/export and Qiskit, Cirq and PennyLane code.",
};

export default function QuantumLabPage() {
  return (
    <main className="min-h-screen w-full bg-[#050b14]">
      <QuantumLab />
    </main>
  );
}
