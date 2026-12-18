import type { Metadata } from "next";
import CodingPlayground from "@/components/coding/CodingPlayground";

export const metadata: Metadata = {
  title: "Run Qiskit, Cirq and PennyLane online: quantum coding playground",
  description: "Write and run Qiskit, Cirq and PennyLane quantum programs in your browser with nothing to install: examples, autosave and an AI assistant that explains and fixes your code.",
};

export default function CodingPage() {
  return (
    <main className="bg-[#05070d]">
      <h1 className="sr-only">Quantum coding playground: run Qiskit, Cirq and PennyLane online</h1>
      <CodingPlayground />
    </main>
  );
}
