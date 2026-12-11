import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronRight } from "lucide-react";

import { JsonLd } from "@/components/seo/JsonLd";
import { card, secondary } from "@/components/ui/Plain";
import { guidesIn, HELP_GUIDES, HELP_UPDATED, helpCategory, helpGuide } from "@/data/help";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return HELP_GUIDES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = helpGuide((await params).slug);
  if (!guide) return {};
  return {
    title: guide.title,
    description: guide.summary,
    alternates: { canonical: `/help/${guide.slug}` },
  };
}

export default async function HelpGuidePage({ params }: Props) {
  const guide = helpGuide((await params).slug);
  if (!guide) notFound();

  const category = helpCategory(guide.category);
  const url = `${site.url}/help/${guide.slug}`;
  const related = guidesIn(guide.category).filter((item) => item.slug !== guide.slug).slice(0, 5);
  const absolute = (href: string) => `${site.url}${href}`;

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "HowTo",
              "@id": `${url}#howto`,
              name: guide.title,
              description: guide.summary,
              url,
              inLanguage: "en",
              dateModified: HELP_UPDATED,
              step: guide.steps.map((text, index) => ({
                "@type": "HowToStep",
                position: index + 1,
                text,
                url: `${url}#step-${index + 1}`,
              })),
              publisher: { "@type": "Organization", name: site.name, url: site.url },
            },
            {
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: guide.title,
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: [guide.summary, ...guide.steps.map((step, index) => `${index + 1}. ${step}`), ...(guide.notes ?? [])].join(" "),
                  },
                },
              ],
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: site.name, item: site.url },
                { "@type": "ListItem", position: 2, name: "Help Centre", item: absolute("/help") },
                { "@type": "ListItem", position: 3, name: category.title, item: absolute(`/help#${category.id}`) },
                { "@type": "ListItem", position: 4, name: guide.title, item: url },
              ],
            },
          ],
        }}
      />

      <article className="mx-auto max-w-3xl px-4 pb-24 pt-28 sm:px-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-white/50">
          <Link href="/help" className="transition hover:text-white">Help Centre</Link>
          <ChevronRight size={14} aria-hidden />
          <Link href={`/help#${category.id}`} className="transition hover:text-white">{category.title}</Link>
        </nav>

        <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">{guide.title}</h1>
        <p className="mt-4 text-lg leading-8 text-white/75">{guide.summary}</p>

        <section className={`${card} mt-8`}>
          <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-300">Steps</h2>
          <ol className="mt-5 space-y-4">
            {guide.steps.map((step, index) => (
              <li key={step} id={`step-${index + 1}`} className="flex scroll-mt-28 gap-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-sm font-semibold text-blue-200" aria-hidden>
                  {index + 1}
                </span>
                <p className="text-base leading-7 text-white/85">
                  <span className="sr-only">Step {index + 1}: </span>
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {guide.notes && guide.notes.length > 0 && (
          <section className="mt-6 rounded-2xl bg-white/[.03] p-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-white/50">Good to know</h2>
            <ul className="mt-4 space-y-3">
              {guide.notes.map((note) => (
                <li key={note} className="flex gap-3 text-sm leading-6 text-white/75">
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/35" aria-hidden />
                  {note}
                </li>
              ))}
            </ul>
          </section>
        )}

        {guide.links && guide.links.length > 0 && (
          <section className="mt-6">
            <h2 className="text-sm font-semibold text-white/60">Go there</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {guide.links.map((link) => (
                <Link key={link.href} href={link.href} className={secondary}>
                  {link.label}
                  <ArrowRight size={14} />
                </Link>
              ))}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-semibold">More on {category.title.toLowerCase()}</h2>
            <ul className="mt-4 space-y-2">
              {related.map((item) => (
                <li key={item.slug}>
                  <Link href={`/help/${item.slug}`} className="block rounded-xl bg-white/[.04] px-5 py-4 text-sm font-semibold transition hover:bg-white/[.08]">
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-12 text-sm leading-6 text-white/55">
          Didn&apos;t answer your question? <Link href="/help" className="font-semibold text-blue-300 hover:text-blue-200">Search the Help Centre</Link>,{" "}
          <Link href="/support" className="font-semibold text-blue-300 hover:text-blue-200">open a support request</Link> or{" "}
          <Link href="/contact" className="font-semibold text-blue-300 hover:text-blue-200">contact us</Link>.
        </p>
      </article>
    </main>
  );
}
