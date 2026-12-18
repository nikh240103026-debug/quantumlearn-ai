import { previewCard, previewSize, previewType } from "@/components/seo/PreviewCard";
import { CIRCUITS } from "@/lib/circuit-library";
import { getTemplate } from "@/lib/quantum/templates";

// The link preview for a circuit in the library.
export const alt = "A quantum circuit with its code and simulated results";
export const size = previewSize;
export const contentType = previewType;

export function generateStaticParams() {
  return CIRCUITS.map(({ id }) => ({ id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const template = getTemplate((await params).id);
  return previewCard({
    kicker: "Quantum circuit library",
    title: template?.name ?? "Quantum circuits",
    subtitle: template ? `${template.category} · ${template.level} · ${template.qubits} ${template.qubits === 1 ? "qubit" : "qubits"}` : undefined,
    tags: ["Diagram", "Simulation", "Qiskit · Cirq · PennyLane", "OpenQASM"],
  });
}
