import type { Metadata } from "next";
import CodingTutorials from "@/components/coding/CodingTutorials";

export const metadata: Metadata = {
  title: "Qiskit tutorials",
  description: "Step-by-step quantum coding lessons for Qiskit, Cirq and PennyLane, with code you can run.",
};

export default function CodingTutorialsPage() {
  return (
    <main className="bg-[#05070d]">
      <CodingTutorials />
    </main>
  );
}
