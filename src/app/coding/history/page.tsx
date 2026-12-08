import type { Metadata } from "next";
import CodeHistory from "@/components/coding/CodeHistory";

export const metadata: Metadata = {
  title: "My code",
};

export default function CodeHistoryPage() {
  return <CodeHistory />;
}
