/* eslint-disable @next/next/no-img-element -- YouTube thumbnails, already sized */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Clock, Crown, FlaskConical, ListVideo, Lock, Play } from "lucide-react";

import { PassOffer } from "@/components/masterclass/PassOffer";
import { PremiumBadge } from "@/components/masterclass/PremiumBadge";
import { PremiumLink } from "@/components/premium/PremiumLink";
import { JsonLd } from "@/components/seo/JsonLd";
import { site } from "@/lib/site";
import { MASTERCLASS_MODULES } from "@/data/masterclassSyllabus";
import { MODULE_PLAYLISTS } from "@/data/masterclassVideos";
import { price } from "@/lib/billing-format";
import {
  ALL_LECTURES,
  FREE_MODULES,
  formatDuration,
  isComplete,
  LEVELS,
  MASTERCLASS_TITLE,
  type LectureProgress,
  type MasterclassVideo,
} from "@/lib/masterclass";
import { getAccess, getProgress, getVideos } from "@/lib/masterclass-server";
import { TIER_TEXT, TIERS, tierStyle } from "@/lib/masterclass-tiers";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `${MASTERCLASS_TITLE}: quantum computing video course, beginner to advanced`,
  description:
    "A quantum computing video course of 150 lectures: qubits, gates, entanglement, Deutsch–Jozsa, Grover, Shor, error correction and more. Every lecture has a quiz and a hands-on Quantum Lab exercise. Module 01 is free.",
  alternates: { canonical: "/masterclass" },
};

const thumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

export default async function MasterclassPage({ searchParams }: { searchParams: Promise<{ module?: string | string[] }> }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [videos, access, progress] = await Promise.all([
    getVideos(),
    getAccess(user?.id ?? null),
    user ? getProgress(supabase, user.id) : Promise.resolve(new Map<string, LectureProgress>()),
  ]);

  const published = ALL_LECTURES.filter((lecture) => videos.has(lecture.code));
  const seconds = published.reduce((sum, lecture) => sum + (videos.get(lecture.code)?.durationSeconds ?? 0), 0);
  // The first published lecture not yet complete, or the first one.
  const nextUp = published.find((lecture) => !isComplete(progress.get(lecture.code)) && !progress.get(lecture.code)?.watched) ?? published[0];
  const started = user && progress.size > 0;
  // The pass is on sale and this learner hasn't got it: all but the free module is locked.
  const locked = !access.open;
  const onSale = Boolean(access.product);
  const nextLocked = Boolean(nextUp) && locked && !FREE_MODULES.includes(ALL_LECTURES.find((lecture) => lecture.code === nextUp?.code)?.module ?? 0);
  // ?module=N (from the roadmap plates) opens that module; otherwise the one with the next lecture.
  const asked = Number((await searchParams).module);
  const openModule = MASTERCLASS_MODULES.some((m) => m.number === asked)
    ? asked
    : ALL_LECTURES.find((lecture) => lecture.code === nextUp?.code)?.module ?? 1;

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      {/* The course for search engines: what it is, who runs it, how it is taught and what it costs. */}
      <JsonLd
        data={{
          "@type": "Course",
          name: MASTERCLASS_TITLE,
          description: `${ALL_LECTURES.length} video lectures on quantum computing, from first principles to research-level topics, each with a quiz and a hands-on Quantum Lab exercise.`,
          url: `${site.url}/masterclass`,
          inLanguage: "en",
          educationalLevel: "Beginner to advanced",
          provider: { "@type": "Organization", name: site.name, sameAs: site.url },
          hasCourseInstance: {
            "@type": "CourseInstance",
            courseMode: "online",
            ...(seconds > 0 && { courseWorkload: `PT${Math.max(1, Math.round(seconds / 3600))}H` }),
          },
          offers: access.product
            ? { "@type": "Offer", category: "Paid", price: access.product.amount_paise / 100, priceCurrency: "INR", url: `${site.url}/pricing` }
            : { "@type": "Offer", category: "Free", price: 0, priceCurrency: "INR" },
          hasPart: published.slice(0, 60).map((lecture) => ({ "@type": "LearningResource", name: lecture.title, url: `${site.url}/masterclass/${lecture.code}` })),
        }}
      />
      <section className="relative overflow-hidden bg-gradient-to-b from-amber-950/70 via-[#0d0a05] to-[#05070d]">
        <div className="mx-auto grid max-w-[1300px] gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:px-8 lg:pt-16">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-[.2em] text-amber-300">
              <PremiumBadge premium={onSale} /> Video course · Beginner → Advanced
            </p>
            <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl"><span className="bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-500 bg-clip-text text-transparent">{MASTERCLASS_TITLE}</span></h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-white/80">
              150 lectures from first principles to research-level quantum computing. Every hands-on part is done in the
              QuantumLearn Quantum Lab, so you can repeat each result yourself.
            </p>
            <dl className="mt-8 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Lectures", `${published.length} of 150`],
                ["Video so far", seconds ? formatDuration(seconds) : "—"],
                ["Levels", "3"],
                ["Modules", "14"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-amber-400/[.07] px-4 py-3">
                  <dt className="text-xs text-amber-200/70">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            {nextUp && (
              <LectureLink
                href={`/masterclass/${nextUp.code}`}
                locked={nextLocked}
                lecture={nextUp}
                className="mt-8 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-6 py-3 text-sm font-semibold text-stone-950 shadow-lg shadow-amber-900/40 transition hover:from-amber-200 hover:to-yellow-400"
              >
                {nextLocked ? <Lock size={15} /> : <Play size={16} fill="currentColor" />} {started ? "Continue" : "Start"} with {nextUp.code} · {nextUp.title}
              </LectureLink>
            )}
          </div>

          <div className="space-y-4">
            {access.pass ? (
              <p className="rounded-2xl bg-emerald-500/10 p-5 text-sm leading-6 text-emerald-100">
                <CheckCircle2 size={18} className="mb-2 text-emerald-300" />
                The whole Masterclass is yours: every lecture video, quiz, lab exercise, your progress and a certificate for each level.
              </p>
            ) : access.product ? (
              <PassOffer
                signedIn={Boolean(user)}
                product={{ id: access.product.id, kind: access.product.kind, title: access.product.title, price: price(access.product.amount_paise), days: access.product.days }}
              />
            ) : (
              <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-white/[.04] to-white/[.04] p-5 text-sm leading-6 text-white/80">
                <p className="flex items-center gap-2 font-semibold text-amber-100"><Crown size={16} className="text-amber-300" /> Free while the course is being released</p>
                <p className="mt-2">Watch every lecture, take its quiz, do its lab exercise and track your progress. Finish a level to earn its certificate.</p>
              </div>
            )}
            <ul className="space-y-2 text-sm text-white/75">
              <li className="flex gap-3 rounded-2xl bg-amber-400/[.05] px-4 py-3"><Clock size={16} className="mt-0.5 shrink-0 text-amber-300" /> 8–10 minute lectures with chapters and timestamped notes</li>
              <li className="flex gap-3 rounded-2xl bg-amber-400/[.05] px-4 py-3"><FlaskConical size={16} className="mt-0.5 shrink-0 text-amber-300" /> A graded Lab exercise after every lecture</li>
              <li className="flex gap-3 rounded-2xl bg-amber-400/[.05] px-4 py-3"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-300" /> Module {FREE_MODULES.map((n) => String(n).padStart(2, "0")).join(", ")} is a free sample, extras included</li>
            </ul>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1300px] space-y-10 px-4 pb-24 pt-4 sm:px-6 lg:px-8">
        {LEVELS.map((level) => {
          const modules = MASTERCLASS_MODULES.filter((m) => m.level === level.id);
          const codes = modules.flatMap((m) => m.lectures.map((lecture) => lecture.code));
          const done = codes.filter((code) => isComplete(progress.get(code))).length;
          return (
            <section
              key={level.id}
              aria-labelledby={`level-${level.id}`}
              style={tierStyle(level.id)}
              className="rounded-3xl bg-[radial-gradient(ellipse_at_top_left,rgb(var(--tier-rgb)/.14),transparent_60%)] p-3 sm:p-5"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 id={`level-${level.id}`} className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
                    <Crown size={20} className="text-[var(--tier)]" /> <span className={TIER_TEXT}>{level.title} batch</span>
                    <span className="text-xs font-semibold uppercase tracking-[.2em] text-white/50">{TIERS[level.id].metal}</span>
                  </h2>
                  <p className="mt-1 text-sm text-white/70">{level.blurb} {codes[0]}–{codes[codes.length - 1]}.</p>
                </div>
                {started && (
                  <div className="w-full max-w-xs">
                    <p className="text-right text-xs text-white/65">{done} of {codes.length} complete · certificate at {codes.length}</p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[rgb(var(--tier-rgb)/.12)]">
                      <div className="h-full rounded-full bg-gradient-to-r from-[var(--tier-deep)] to-[var(--tier)]" style={{ width: `${(done / codes.length) * 100}%` }} />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 space-y-2">
                {modules.map((m) => (
                  <ModuleBlock key={m.number} module={m} videos={videos} progress={progress} open={m.number === openModule} locked={locked} onSale={onSale} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}

function LectureLink({
  href,
  locked,
  lecture,
  className,
  children,
}: {
  href: string;
  locked: boolean;
  lecture: { code: string; title: string };
  className: string;
  children: ReactNode;
}) {
  if (!locked) return <Link href={href} className={className}>{children}</Link>;
  return (
    <PremiumLink href={href} className={className} request={{ kind: "masterclass", reason: `${lecture.code} · ${lecture.title} is a premium lecture. Unlock it to watch it, with its quiz, Lab exercise and certificate.` }}>
      {children}
    </PremiumLink>
  );
}

function ModuleBlock({
  module: m,
  videos,
  progress,
  open,
  locked: passLocked,
  onSale,
}: {
  module: (typeof MASTERCLASS_MODULES)[number];
  videos: Map<string, MasterclassVideo>;
  progress: Map<string, LectureProgress>;
  open: boolean;
  /** The pass is on sale and this learner hasn't got it. */
  locked: boolean;
  onSale: boolean;
}) {
  const ready = m.lectures.filter((lecture) => videos.has(lecture.code)).length;
  const free = FREE_MODULES.includes(m.number);
  return (
    <details id={`module-${m.number}`} open={open} className="group scroll-mt-24 rounded-2xl bg-gradient-to-r from-[rgb(var(--tier-rgb)/.07)] to-white/[.025] open:from-[rgb(var(--tier-rgb)/.12)] open:to-white/[.04]">
      <summary className="flex cursor-pointer list-none items-center gap-4 rounded-2xl px-4 py-4 transition hover:bg-[rgb(var(--tier-rgb)/.07)] sm:px-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[var(--tier-light)] to-[var(--tier-deep)] font-mono text-sm font-bold text-[var(--tier-ink)]">{String(m.number).padStart(2, "0")}</span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">{m.title} <PremiumBadge size="xs" tone="tier" premium={onSale && !free} /></span>
          <span className="mt-0.5 block text-xs text-white/60">
            {m.lectures[0].code}–{m.lectures[m.lectures.length - 1].code} · {m.lectures.length} lectures · {ready ? `${ready} published` : "coming soon"}
            {free && " · free sample"}
          </span>
        </span>
        <ChevronDown size={18} className="shrink-0 text-white/60 transition group-open:rotate-180" />
      </summary>
      {/* The playlist plays every lecture on YouTube, so a locked module never sends its link. */}
      {(free || !passLocked) && MODULE_PLAYLISTS[m.number] && (
        <a
          href={`https://www.youtube.com/playlist?list=${MODULE_PLAYLISTS[m.number]}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mx-4 mb-2 inline-flex items-center gap-1.5 rounded-full bg-[rgb(var(--tier-rgb)/.12)] px-3 py-1.5 text-xs font-semibold text-[var(--tier-light)] transition hover:bg-[rgb(var(--tier-rgb)/.22)] sm:mx-5"
        >
          <ListVideo size={14} /> Module {String(m.number).padStart(2, "0")} playlist on YouTube
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      )}
      <ol className="space-y-1 px-2 pb-3 sm:px-3">
        {m.lectures.map((lecture) => {
          const video = videos.get(lecture.code);
          const mine = progress.get(lecture.code);
          const complete = isComplete(mine);
          const locked = passLocked && !free && Boolean(video);
          return (
            <li key={lecture.code}>
              <LectureLink
                href={`/masterclass/${lecture.code}`}
                locked={locked}
                lecture={lecture}
                className={`group/row flex items-center gap-3 rounded-xl p-2 transition sm:gap-4 ${video ? "hover:bg-[rgb(var(--tier-rgb)/.1)]" : "opacity-60 hover:opacity-90"}`}
              >
                <span className="relative block w-24 shrink-0 overflow-hidden rounded-lg bg-white/[.05] sm:w-32">
                  {video ? (
                    <>
                      {/* A thumbnail's address holds the video id, so a locked lecture shows a plain tile. */}
                      {locked ? (
                        <span className="block aspect-video w-full bg-gradient-to-br from-[rgb(var(--tier-rgb)/.25)] to-black/40" />
                      ) : (
                        <img src={thumbnail(video.youtubeId)} alt="" loading="lazy" width={320} height={180} className="aspect-video w-full object-cover" />
                      )}
                      <span className="absolute left-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-gradient-to-br from-[var(--tier-light)] to-[var(--tier)] text-[var(--tier-ink)]" aria-hidden="true"><Crown size={11} strokeWidth={2.5} /></span>
                      {locked && (
                        <span className="absolute inset-0 grid place-items-center" aria-hidden="true">
                          <span className="grid h-8 w-8 place-items-center rounded-full bg-black/55 text-[var(--tier-light)] backdrop-blur-sm"><Lock size={14} /></span>
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="grid aspect-video place-items-center font-mono text-xs text-white/50">{lecture.code}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-mono text-xs text-[var(--tier)]">{lecture.code}{lecture.labSession && " · Lab session"}</span>
                  <span className="mt-0.5 block text-sm font-semibold leading-5 transition group-hover/row:text-[var(--tier-light)]">{lecture.title}</span>
                  <span className="mt-0.5 hidden truncate text-xs text-white/55 sm:block">{lecture.goals}</span>
                </span>
                <span className="shrink-0 text-right text-xs">
                  {complete ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300"><CheckCircle2 size={14} /> Complete</span>
                  ) : mine?.watched ? (
                    <span className="text-[var(--tier-light)]">Watched</span>
                  ) : locked ? (
                    <span className="inline-flex flex-col items-end gap-0.5">
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--tier-light)]"><Lock size={12} /> Premium</span>
                      <span className="text-white/50">{formatDuration(video?.durationSeconds ?? null)}</span>
                    </span>
                  ) : video ? (
                    <span className="text-white/65">{formatDuration(video.durationSeconds)}</span>
                  ) : (
                    <span className="text-white/45">Soon</span>
                  )}
                </span>
              </LectureLink>
            </li>
          );
        })}
      </ol>
    </details>
  );
}
