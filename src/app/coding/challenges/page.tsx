import type { Metadata } from "next";
import CodingChallenges from "@/components/coding/CodingChallenges";

export const metadata: Metadata = {
  title: "Coding challenges",
  description: "Short quantum programming challenges, checked automatically on the simulator.",
};

export default function CodingChallengesPage() {
  return (
    <main className="bg-[#05070d]">
      <CodingChallenges />
    </main>
  );
}
