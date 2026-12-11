import type { Metadata } from "next";

import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "System status",
  description: `Live status of ${site.name}: the website, accounts and learning data, and the code and quantum simulators.`,
  alternates: { canonical: "/status" },
};

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return children;
}
