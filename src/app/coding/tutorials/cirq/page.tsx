import type { Metadata } from "next";
import CodingTutorials from "@/components/coding/CodingTutorials";

export const metadata: Metadata = {
  title: "Cirq tutorials",
  description: "Step-by-step Cirq lessons with code you can run in the browser.",
};

export default function CirqTutorialsPage() {
  return (
    <main className="bg-[#05070d]">
      <CodingTutorials initialFramework="Cirq" />
    </main>
  );
}
