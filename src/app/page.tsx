import { Hero } from "@/components/landing/Hero";
import { TechMarquee } from "@/components/landing/TechMarquee";
import { FeaturesSection } from "@/components/landing/FeaturesSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { CurriculumExplorer } from "@/components/landing/CurriculumExplorer";
import { SdkExport } from "@/components/landing/SdkExport";
import { TrustSection } from "@/components/landing/TrustSection";
import type { Metadata } from "next";

import { FaqSection, FAQS } from "@/components/landing/FaqSection";
import { JsonLd } from "@/components/seo/JsonLd";
import { platformFacts } from "@/lib/platform-facts";
import { site } from "@/lib/site";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { PremiumSection } from "@/components/landing/PremiumSection";
import { PremiumWelcome } from "@/components/premium/PremiumWelcome";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: { absolute: `${site.name}: learn quantum computing with lessons, a circuit simulator and an AI tutor` },
  description:
    "Learn quantum computing by building it: structured lessons, a drag-and-drop quantum circuit simulator, Qiskit, Cirq and PennyLane coding in the browser, practice tests, certificates and an AI tutor.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <main className="bg-[#05070d]">
      {/* What the product is, and the questions people ask about it, in a form machines can read. */}
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "WebApplication",
              "@id": `${site.url}/#app`,
              name: site.name,
              url: site.url,
              description: site.description,
              applicationCategory: "EducationalApplication",
              operatingSystem: "Any (web browser)",
              browserRequirements: "Requires JavaScript",
              inLanguage: "en",
              audience: { "@type": "EducationalAudience", educationalRole: "student" },
              featureList: [
                "Structured quantum computing lessons with quizzes",
                "Drag-and-drop quantum circuit simulator for up to 12 qubits",
                "State vector, Bloch sphere, density matrix and unitary views",
                `${platformFacts.algorithmTemplates} ready-made quantum algorithms`,
                "Qiskit, Cirq, PennyLane and OpenQASM export",
                "In-browser Python coding with Qiskit, Cirq and PennyLane",
                "AI tutor for step-by-step explanations",
                "Practice tests and verifiable certificates",
              ],
              publisher: { "@id": `${site.url}/#organization` },
            },
            {
              "@type": "FAQPage",
              mainEntity: FAQS.map((item) => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
              })),
            },
          ],
        }}
      />
      <PremiumWelcome />
      <Hero />
      <TechMarquee />
      <FeaturesSection />
      <HowItWorks />
      <CurriculumExplorer />
      <SdkExport />
      <TrustSection />
      <PremiumSection />
      <FaqSection />
      <FinalCTA />
      <Footer />
    </main>
  );
}
