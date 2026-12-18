import type { Metadata } from "next";
import CodingChallenges from "@/components/coding/CodingChallenges";

export const metadata: Metadata = {
  title: "Quantum programming challenges, checked automatically",
  description: "Short quantum programming challenges, checked automatically on the simulator.",
};

export default function CodingChallengesPage() {
  return (
    <main className="bg-[#05070d]">
      <CodingChallenges />
    </main>
  );
}
