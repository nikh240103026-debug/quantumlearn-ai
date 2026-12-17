"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";

import { moduleForChapter, moduleLabel } from "@/lib/practice/practice-scope";

import { Reveal } from "./motion";
import { Chip, SectionHeading } from "./ui";

type Analysis = {
  strengths: string[];
  weakAreas: string[];
  learningPattern: string;
  practicePattern: string;
  recommendedNextTopic: string;
  recommendedChapter: number | null;
  recommendedDifficulty: string;
  reason: string;
  priorityActions: string[];
};

type AnalysisResponse = {
  analysis?: Analysis;
  error?: string;
};

/*
 * AI coach: POST /api/ai/analyze reads the learner's own records and
 * returns a plan. Rate-limited server-side (lib/ai-guards).
 */
export default function PersonalizedLearningPath() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as AnalysisResponse;
      if (!response.ok || !data.analysis) {
        throw new Error(data.error ?? "Your learning path couldn't be made right now. Please try again.");
      }
      setAnalysis(data.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your learning path couldn't be made right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id="coach" aria-labelledby="coach-title" className="scroll-mt-44">
      <Reveal>
        <SectionHeading
          index="05"
          eyebrow="AI coach"
          title="A plan built from your own record."
          intro="The coach reads your lessons, practice scores, coding and lab work, then tells you what to do next and why."
        />
      </Reveal>

      <Reveal>
        <div className="qd-spot relative overflow-hidden rounded-[32px] bg-gradient-to-br from-indigo-500/20 via-blue-500/10 to-white/[.03] p-6 sm:p-10">
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl"
            aria-hidden
          />

          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-400/20 text-indigo-300">
                <Sparkles size={22} aria-hidden />
              </span>
              <div>
                <p className="text-lg font-medium tracking-tight text-white">
                  {analysis ? "Your personal learning path" : "Get your personal learning path"}
                </p>
                <p className="text-sm text-white/50">Takes about 10 seconds. Uses one AI request.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={generate}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_18px_40px_-16px_rgba(79,70,229,0.9)] transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60 sm:self-auto"
            >
              {loading ? (
                <>
                  <RefreshCw size={15} className="motion-safe:animate-spin" aria-hidden /> Analysing your record…
                </>
              ) : analysis ? (
                <>
                  <RefreshCw size={15} aria-hidden /> Refresh plan
                </>
              ) : (
                <>
                  <Sparkles size={15} aria-hidden /> Make my plan
                </>
              )}
            </button>
          </div>

          <div aria-live="polite">
            {error && (
              <p role="alert" className="relative mt-6 rounded-2xl bg-red-400/10 p-4 text-sm text-red-300">
                {error}
              </p>
            )}

            {loading && (
              <div className="relative mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="rounded-2xl bg-white/[.04] p-5">
                    <div className="qd-skeleton h-3 w-24 rounded-full" />
                    <div className="qd-skeleton mt-5 h-5 w-3/4 rounded-full" />
                    <div className="qd-skeleton mt-3 h-3 w-full rounded-full" />
                    <div className="qd-skeleton mt-2 h-3 w-5/6 rounded-full" />
                  </div>
                ))}
              </div>
            )}

            {analysis && !loading && <Plan analysis={analysis} />}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Plan({ analysis }: { analysis: Analysis }) {
  // The coach still answers with an old chapter number; learners see the
  // module that chapter's questions belong to.
  const practiceModule = analysis.recommendedChapter ? moduleForChapter(analysis.recommendedChapter) : null;

  return (
    <div className="relative mt-8 space-y-4">
      <div className="rounded-3xl bg-white/[.05] p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300">Do this next</p>
          {analysis.recommendedDifficulty && <Chip tone="attention">{analysis.recommendedDifficulty}</Chip>}
          {practiceModule && <Chip tone="info">{moduleLabel(practiceModule)}</Chip>}
        </div>
        <p className="mt-4 text-2xl font-medium leading-tight tracking-[-0.03em] text-white sm:text-3xl">
          {analysis.recommendedNextTopic}
        </p>
        {analysis.reason && <p className="mt-3 max-w-3xl text-sm leading-7 text-white/60">{analysis.reason}</p>}
        {practiceModule && (
          <Link
            href={`/practice?moduleId=${encodeURIComponent(practiceModule)}`}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/[.08] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[.14]"
          >
            Practise {moduleLabel(practiceModule)} <ArrowRight size={14} aria-hidden />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <List title="Strengths" tone="text-emerald-300" items={analysis.strengths} empty="Not enough evidence yet." />
        <List title="Focus areas" tone="text-amber-300" items={analysis.weakAreas} empty="No clear weak areas yet." />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Text title="How you learn" text={analysis.learningPattern} />
        <Text title="How you practise" text={analysis.practicePattern} />
      </div>

      {analysis.priorityActions.length > 0 && (
        <div className="rounded-3xl bg-white/[.04] p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">Priority actions</p>
          <ol className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {analysis.priorityActions.map((action, index) => (
              <li key={`${index}-${action}`} className="flex gap-4 rounded-2xl bg-white/[.03] p-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-400/15 text-xs font-bold text-indigo-300">
                  {index + 1}
                </span>
                <span className="text-sm leading-6 text-white/70">{action}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function List({ title, tone, items, empty }: { title: string; tone: string; items: string[]; empty: string }) {
  return (
    <div className="rounded-3xl bg-white/[.04] p-6">
      <p className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${tone}`}>{title}</p>
      {items.length ? (
        <ul className="mt-4 space-y-2.5">
          {items.map((item, index) => (
            <li key={`${index}-${item}`} className="text-sm leading-6 text-white/70">
              {item}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-white/45">{empty}</p>
      )}
    </div>
  );
}

function Text({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-3xl bg-white/[.04] p-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/40">{title}</p>
      <p className="mt-3 text-sm leading-7 text-white/65">{text || "Not enough activity to tell yet."}</p>
    </div>
  );
}
