import QuantumCircuitSimulator from "@/components/quantum-lab/QuantumCircuitSimulator";

export default function QuantumLabPage() {
  return (
    // This lab has its own fixed dark colours, so it stays dark in light mode.
    <main className="ql-always-dark min-h-screen w-full bg-[#111418]">
      <QuantumCircuitSimulator />
    </main>
  );
}