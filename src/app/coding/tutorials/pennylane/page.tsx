import type { Metadata } from "next";
import CodingTutorials from "@/components/coding/CodingTutorials";

export const metadata: Metadata = {
  title: "PennyLane tutorials",
  description: "Step-by-step PennyLane lessons with code you can run in the browser.",
};

export default function PennyLaneTutorialsPage() {
  return (
    <main className="bg-[#05070d]">
      <CodingTutorials initialFramework="PennyLane" />
    </main>
  );
}
