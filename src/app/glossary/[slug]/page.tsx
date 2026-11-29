import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/seo/JsonLd";
import { card, PlainPage, primary } from "@/components/ui/Plain";
import { getTerm, GLOSSARY } from "@/data/glossary";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return GLOSSARY.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const term = getTerm((await params).slug);
  if (!term) return {};
  return {
    title: `${term.term}: meaning in quantum computing`,
    description: term.short,
    alternates: { canonical: `/glossary/${term.slug}` },
  };
}

export default async function GlossaryTermPage({ params }: Props) {
  const term = getTerm((await params).slug);
  if (!term) notFound();
  const related = term.related.map(getTerm).filter((item) => item !== undefined);

  return (
    <PlainPage title={term.term} intro={term.short}>
      <JsonLd
        data={{
          "@type": "DefinedTerm",
          name: term.term,
          description: `${term.short} ${term.detail}`,
          url: `${site.url}/glossary/${term.slug}`,
          inDefinedTermSet: `${site.url}/glossary`,
        }}
      />
      <p className="text-lg leading-8 text-white/80">{term.detail}</p>
      {related.length > 0 && (
        <section className={card}>
          <h2 className="text-sm font-semibold">Related terms</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {related.map((item) => (
              <li key={item.slug}>
                <Link href={`/glossary/${item.slug}`} className="block rounded-lg bg-white/[.07] px-4 py-2 text-sm transition hover:bg-white/[.14]">{item.term}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/lessons" className={primary}>Learn it properly</Link>
        <Link href="/glossary" className="rounded-lg bg-white/[.07] px-5 py-2.5 text-sm transition hover:bg-white/[.14]">All terms</Link>
      </div>
    </PlainPage>
  );
}
