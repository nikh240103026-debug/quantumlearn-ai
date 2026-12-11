import type { Metadata } from "next";
import Link from "next/link";

import { JsonLd } from "@/components/seo/JsonLd";
import { card, PlainPage, secondary } from "@/components/ui/Plain";
import { HELP_CATEGORIES, HELP_GUIDES } from "@/data/help";
import { site } from "@/lib/site";

import { HelpBrowser } from "./HelpBrowser";

export const metadata: Metadata = {
  title: "Help Centre",
  description: `Step-by-step answers for ${site.name}: accounts and sign-in, lessons, the Quantum Lab, coding, the AI Tutor, certificates, payments and your data.`,
  alternates: { canonical: "/help" },
};

export default function HelpCentrePage() {
  return (
    <PlainPage
      title="Help Centre"
      intro={`${HELP_GUIDES.length} step-by-step guides to using ${site.name}. Search, or pick a topic.`}
    >
      {/* Question-and-answer data, so search engines and assistants can quote the right steps. */}
      <JsonLd
        data={{
          "@type": "FAQPage",
          name: `${site.name} Help Centre`,
          url: `${site.url}/help`,
          mainEntity: HELP_GUIDES.map((guide) => ({
            "@type": "Question",
            name: guide.title,
            url: `${site.url}/help/${guide.slug}`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `${guide.summary} ${guide.steps.map((step, index) => `${index + 1}. ${step}`).join(" ")}`,
              url: `${site.url}/help/${guide.slug}`,
            },
          })),
        }}
      />

      <HelpBrowser categories={HELP_CATEGORIES} guides={HELP_GUIDES} />

      <section className={card}>
        <h2 className="text-lg font-semibold">Still need help?</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/65">
          Ask the AI Tutor how to do something on the site, open a support request, or tell us about a bug or a wrong answer.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/support" className={secondary}>Support</Link>
          <Link href="/contact" className={secondary}>Contact</Link>
          <Link href="/feedback" className={secondary}>Feedback</Link>
          <Link href="/status" className={secondary}>System status</Link>
        </div>
      </section>
    </PlainPage>
  );
}
