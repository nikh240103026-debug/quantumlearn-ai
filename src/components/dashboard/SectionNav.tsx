"use client";

import { useEffect, useState } from "react";

type Section = { id: string; label: string; badge?: number };

/*
 * Sticky pill under the site header: jumps between dashboard sections
 * and highlights the one on screen.
 */
export function SectionNav({ sections }: { sections: Section[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((element): element is HTMLElement => Boolean(element));

    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        // The first section (in page order) that is meaningfully on screen.
        const current = sections.find((section) => (visible.get(section.id) ?? 0) > 0.05);
        if (current) setActive(current.id);
      },
      { rootMargin: "-140px 0px -45% 0px", threshold: [0, 0.05, 0.2, 0.5] },
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label="Dashboard sections"
      className="sticky top-[85px] z-40 mx-auto flex w-full justify-center px-4 pt-6 sm:px-6"
    >
      <div className="qd-scroll flex max-w-full gap-1 overflow-x-auto rounded-full bg-[#0d111c]/95 p-1.5 shadow-[0_20px_50px_-25px_rgba(0,0,0,0.7)] backdrop-blur-xl">
        {sections.map((section) => {
          const current = section.id === active;
          return (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={current ? "location" : undefined}
              className={`relative flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors duration-300 ${
                current ? "bg-white/[.12] text-white" : "text-white/50 hover:bg-white/[.06] hover:text-white"
              }`}
            >
              {section.label}
              {section.badge ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400/20 px-1.5 text-[10px] font-bold text-amber-300">
                  {section.badge}
                </span>
              ) : null}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
