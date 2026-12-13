import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";
import { GUIDELINES } from "@/data/legal";

export const metadata: Metadata = { title: GUIDELINES.title, description: "What is allowed in the community, and how to report." };

export default function Page() {
  return <LegalDocument doc={GUIDELINES} />;
}
