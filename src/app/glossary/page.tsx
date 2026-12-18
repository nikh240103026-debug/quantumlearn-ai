import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd } from "@/components/seo/JsonLd";
import { PlainPage } from "@/components/ui/Plain";
import { GLOSSARY } from "@/data/glossary";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Quantum computing glossary: key terms explained simply",
  description: `${GLOSSARY.length} quantum computing terms explained in plain language: qubit, superposition, entanglement, the Bloch sphere, quantum gates, Grover's and Shor's algorithms, quantum error correction and more.`,
  alternates: { canonical: "/glossary" },
};

export default function GlossaryPage() {
  const terms = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));

  return (
    <PlainPage title="Quantum computing glossary" intro="The words you meet most often, in plain language.">
      {/* The whole set for search engines; each term page describes itself too. */}
      <JsonLd
        data={{
          "@type": "DefinedTermSet",
          name: "Quantum computing glossary",
          url: `${site.url}/glossary`,
          inLanguage: "en",
          hasDefinedTerm: terms.map((item) => ({
            "@type": "DefinedTerm",
            name: item.term,
            description: item.short,
            url: `${site.url}/glossary/${item.slug}`,
          })),
        }}
      />
      <dl className="grid gap-3 sm:grid-cols-2">
        {terms.map((item) => (
          <div key={item.slug} className="rounded-2xl bg-white/[.04] p-5">
            <dt className="font-semibold">
              <Link href={`/glossary/${item.slug}`} className="transition hover:text-blue-300">{item.term}</Link>
            </dt>
            <dd className="mt-1 text-sm leading-6 text-white/70">{item.short}</dd>
          </div>
        ))}
      </dl>
    </PlainPage>
  );
}
