"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { curriculumModules } from "@/data/quantumCurriculum";
import { SectionIntro } from "@/components/landing/SectionIntro";
import { platformFacts } from "@/lib/platform-facts";

/** Interactive browser over the curriculum: the modules and their topics. */
export function CurriculumExplorer() {
  const [active, setActive] = useState(curriculumModules[0]?.id ?? "");

  const index = Math.max(0, curriculumModules.findIndex((item) => item.id === active));
  const current = curriculumModules[index];
  if (!current) return null;

  const progress = ((index + 1) / curriculumModules.length) * 100;

  return (
    <section id="curriculum" className="relative bg-[#05070d] py-24 text-white sm:py-32">
      <div className="pointer-events-none absolute left-0 top-1/3 h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,rgba(59,130,246,0.16),transparent)] blur-2xl" />
      <div className="relative mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <SectionIntro
            eyebrow="Curriculum"
            title={`${platformFacts.modules} modules. ${platformFacts.topics} topics. Zero hand-waving.`}
            description="From complex numbers to error correction and real quantum programming, in the order the ideas actually depend on each other. Pick a module to see its topics."
          />
          <Link
            href="/roadmap"
            className="ql-reveal group inline-flex shrink-0 items-center gap-2 rounded-lg bg-white/[0.06] px-5 py-3 text-sm font-semibold transition-colors hover:bg-white/[0.1]"
          >
            Full roadmap
            <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="ql-reveal mt-14 grid overflow-hidden rounded-2xl lg:grid-cols-[0.9fr_1.1fr]">
          {/* Module list */}
          <div role="tablist" aria-label="Curriculum modules" className="flex flex-col gap-1 bg-[#0a0e18] p-2">
            {curriculumModules.map((item) => {
              const selected = item.id === current.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActive(item.id)}
                  onMouseEnter={() => setActive(item.id)}
                  className={`relative flex w-full items-center gap-4 rounded-xl px-4 py-4 text-left transition-colors ${
                    selected ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <span
                    className={`absolute inset-y-3 left-0 w-0.5 rounded-full bg-gradient-to-b from-blue-400 to-violet-400 transition-opacity ${
                      selected ? "opacity-100" : "opacity-0"
                    }`}
                  />
                  <span className={`font-mono text-xs ${selected ? "text-blue-300" : "text-white/40"}`}>
                    M{item.moduleNumber}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-medium ${selected ? "text-white" : "text-white/65"}`}>
                      {item.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-white/40">
                      {item.topics.length} topics
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Detail */}
          <div role="tabpanel" aria-label={current.title} className="relative flex flex-col justify-between overflow-hidden bg-[#070a12] p-7 sm:p-10">
            <div className="ql-dots-bg pointer-events-none absolute inset-0 opacity-50" />
            <div key={current.id} className="ql-enter relative" style={{ animationDuration: "0.5s" }}>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/45">
                Module {current.moduleNumber} of {curriculumModules.length} · {current.topics.length} topics
              </p>
              <h3 className="mt-4 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">{current.title}</h3>
              <p className="mt-4 max-w-xl text-base leading-7 text-white/60">{current.description}</p>

              <div className="mt-8">
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/45">Topics</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {current.topics.map((topic) => (
                    <li key={topic.id} className="rounded-md bg-white/[0.06] px-2.5 py-1 text-xs text-white/75">
                      {topic.title}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="relative mt-10">
              <div className="flex justify-between font-mono text-[10px] text-white/45">
                <span>Foundations</span>
                <span>Advanced</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-cyan-400 transition-[width] duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
                <Link
                  href={`/practice?moduleId=${encodeURIComponent(current.id)}`}
                  className="group inline-flex items-center gap-2 text-sm font-semibold text-blue-300 transition-colors hover:text-blue-200"
                >
                  Practise this module
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href={`/ai-tutor?topic=${encodeURIComponent(current.title)}`}
                  className="group inline-flex items-center gap-2 text-sm font-semibold text-white/60 transition-colors hover:text-white"
                >
                  Ask the tutor about it
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
