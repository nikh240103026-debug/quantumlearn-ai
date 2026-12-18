import type { Metadata } from "next";

import QuantumLab from "@/components/quantum-lab/QuantumLab";

export const metadata: Metadata = {
  title: "Quantum Lab: free online quantum circuit simulator",
  description:
    "Build and simulate quantum circuits in your browser, free and without an account: drag-and-drop gates up to 12 qubits, Bloch spheres, state vectors, noise, OpenQASM import and export, and Qiskit, Cirq and PennyLane code. 25 ready-made circuits from Bell states to Shor's algorithm.",
};

export default function QuantumLabPage() {
  return (
    <main className="min-h-screen w-full bg-[#050b14]">
      {/* The lab draws its own toolbar; this names the page for screen readers and search engines. */}
      <h1 className="sr-only">Quantum Lab: online quantum circuit simulator</h1>
      <QuantumLab />
    </main>
  );
}
