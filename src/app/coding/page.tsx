import type { Metadata } from "next";
import CodingPlayground from "@/components/coding/CodingPlayground";

export const metadata: Metadata = {
  title: "Coding playground",
  description: "Write and run Qiskit programs in the browser, with examples, autosave and an AI assistant.",
};

export default function CodingPage() {
  return (
    <main className="bg-[#05070d]">
      <CodingPlayground />
    </main>
  );
}
