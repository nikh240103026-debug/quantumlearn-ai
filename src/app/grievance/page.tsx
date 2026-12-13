import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";
import { GRIEVANCES } from "@/data/legal";

export const metadata: Metadata = { title: GRIEVANCES.title, description: "How to complain, and how quickly we act." };

export default function Page() {
  return <LegalDocument doc={GRIEVANCES} />;
}
