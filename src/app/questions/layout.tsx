import type { Metadata } from "next";

// The list and each question are client pages, so their title lives here.
export const metadata: Metadata = {
  title: "Community Q&A",
  description: "Ask and answer quantum computing questions with other learners.",
};

export default function QuestionsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
