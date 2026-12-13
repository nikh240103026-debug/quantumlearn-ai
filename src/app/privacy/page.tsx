import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";
import { PRIVACY } from "@/data/legal";

export const metadata: Metadata = { title: PRIVACY.title, description: "How we collect, use and protect your information." };

export default function Page() {
  return <LegalDocument doc={PRIVACY} />;
}
