import type { Metadata } from "next";
import AICodingAssistant from "@/components/coding/AICodingAssistant";

export const metadata: Metadata = {
  title: "AI coding assistant",
  description: "Ask questions about your quantum code: explanations, bug fixes and improvements.",
};

export default function CodingAssistantPage() {
  return (
    <main className="bg-[#05070d]">
      <AICodingAssistant />
    </main>
  );
}
