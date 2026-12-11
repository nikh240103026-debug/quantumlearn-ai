"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";

import { input } from "@/components/ui/Plain";
import type { HelpCategoryId, HelpGuide } from "@/data/help";

type Category = { id: HelpCategoryId; title: string; description: string };

/**
 * The guide list with a search box. Every guide is a real link in the page's
 * HTML, so search engines and assistants can follow them without scripts.
 */
export function HelpBrowser({ categories, guides }: { categories: Category[]; guides: HelpGuide[] }) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const results = useMemo(() => {
    if (!words.length) return [];
    return guides
      .map((guide) => {
        const title = guide.title.toLowerCase();
        const rest = [guide.summary, guide.keywords ?? "", ...guide.steps, ...(guide.notes ?? [])].join(" ").toLowerCase();
        // Every word must appear; words in the title count for more.
        if (!words.every((word) => title.includes(word) || rest.includes(word))) return null;
        return { guide, score: words.filter((word) => title.includes(word)).length };
      })
      .filter((item): item is { guide: HelpGuide; score: number } => item !== null)
      .sort((a, b) => b.score - a.score)
      .map((item) => item.guide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, guides]);

  return (
    <>
      <div className="relative max-w-2xl">
        <label htmlFor="help-search" className="sr-only">Search the Help Centre</label>
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
        <input
          id="help-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search, for example “change password” or “certificate”"
          className={`${input} py-4 pl-11`}
        />
      </div>

      {words.length > 0 ? (
        <section aria-live="polite">
          <h2 className="text-sm font-semibold text-white/60">
            {results.length === 0 ? "No guides match that." : `${results.length} ${results.length === 1 ? "guide" : "guides"} found`}
          </h2>
          {results.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-white/60">
              Try fewer or different words, or <Link href="/contact" className="font-semibold text-blue-300 hover:text-blue-200">contact us</Link>.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {results.map((guide) => (
                <GuideLink key={guide.slug} guide={guide} />
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <nav aria-label="Help topics" className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <a key={category.id} href={`#${category.id}`} className="rounded-full bg-white/[.06] px-4 py-2 text-sm font-semibold text-white/70 transition hover:bg-white/[.12] hover:text-white">
                {category.title}
              </a>
            ))}
          </nav>

          {categories.map((category) => {
            const list = guides.filter((guide) => guide.category === category.id);
            if (!list.length) return null;
            return (
              <section key={category.id} id={category.id} className="scroll-mt-28">
                <h2 className="text-2xl font-semibold tracking-[-0.03em]">{category.title}</h2>
                <p className="mt-1 text-sm text-white/55">{category.description}</p>
                <ul className="mt-4 space-y-2">
                  {list.map((guide) => (
                    <GuideLink key={guide.slug} guide={guide} />
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </>
  );
}

function GuideLink({ guide }: { guide: HelpGuide }) {
  return (
    <li>
      <Link href={`/help/${guide.slug}`} className="group flex items-start justify-between gap-4 rounded-2xl bg-white/[.04] p-5 transition hover:bg-white/[.08]">
        <span>
          <span className="block font-semibold text-white">{guide.title}</span>
          <span className="mt-1 block text-sm leading-6 text-white/60">{guide.summary}</span>
        </span>
        <ArrowRight size={16} className="mt-1 shrink-0 text-white/35 transition-transform group-hover:translate-x-1 group-hover:text-white" />
      </Link>
    </li>
  );
}
