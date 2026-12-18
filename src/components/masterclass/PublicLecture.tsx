import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarClock, Clock, FlaskConical, ListVideo, Lock, Play, Target } from "lucide-react";

import { PremiumBadge } from "@/components/masterclass/PremiumBadge";
import { JsonLd } from "@/components/seo/JsonLd";
import { ALL_LECTURES, clock, formatDuration, isFreeLecture, LEVELS, MASTERCLASS_TITLE, type MasterclassModule, type MasterclassVideo } from "@/lib/masterclass";
import { TIER_TEXT, TIERS, tierStyle } from "@/lib/masterclass-tiers";
import { site } from "@/lib/site";

type Lecture = (typeof ALL_LECTURES)[number];

type Props = {
  lecture: Lecture;
  module: MasterclassModule;
  previous: Lecture | null;
  next: Lecture | null;
  video: MasterclassVideo | null;
  /** What opens the Masterclass, when it is on sale. */
  offer: { title: string; price: string } | null;
  signIn: string;
};

const two = (n: number) => String(n).padStart(2, "0");

/**
 * A lecture for visitors and search engines: what it teaches, its lab and
 * chapters, the rest of its module, and the way in. The video itself is only
 * for signed-in learners.
 */
export function PublicLecture({ lecture, module, previous, next, video, offer, signIn }: Props) {
  const free = isFreeLecture(lecture.code);
  const level = LEVELS.find((item) => item.id === lecture.level)!;
  const tier = TIERS[lecture.level];
  const url = `${site.url}/masterclass/${lecture.code}`;
  const premium = Boolean(offer) && !free;

  return (
    <main
      className="min-h-screen bg-[#05070d] bg-[radial-gradient(ellipse_at_top,rgb(var(--tier-rgb)/.16),transparent_55%)] text-white"
      style={tierStyle(lecture.level)}
    >
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "LearningResource",
              name: lecture.title,
              description: `${lecture.goals}. In the Quantum Lab: ${lecture.lab}.`,
              url,
              inLanguage: "en",
              learningResourceType: lecture.labSession ? "Lab session" : "Video lecture",
              educationalLevel: level.title,
              teaches: lecture.goals,
              isAccessibleForFree: free || !offer,
              ...(video?.durationSeconds && { timeRequired: `PT${Math.max(1, Math.round(video.durationSeconds / 60))}M` }),
              isPartOf: { "@type": "Course", name: MASTERCLASS_TITLE, url: `${site.url}/masterclass` },
              provider: { "@type": "Organization", name: site.name, url: site.url },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: MASTERCLASS_TITLE, item: `${site.url}/masterclass` },
                { "@type": "ListItem", position: 2, name: `Module ${two(module.number)}: ${module.title}`, item: `${site.url}/masterclass?module=${module.number}` },
                { "@type": "ListItem", position: 3, name: lecture.title, item: url },
              ],
            },
          ],
        }}
      />

      <div className="mx-auto max-w-[1200px] px-4 pb-24 pt-24 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/65">
          <Link href="/masterclass" className="inline-flex items-center gap-1.5 text-[var(--tier-light)] transition hover:text-white">
            <ArrowLeft size={15} /> {MASTERCLASS_TITLE}
          </Link>
          <span aria-hidden>/</span>
          <Link href={`/masterclass?module=${module.number}#module-${module.number}`} className="transition hover:text-white">
            {level.title} batch · Module {two(module.number)} · {module.title}
          </Link>
        </nav>

        <header className="mt-5 max-w-3xl">
          <p className="flex flex-wrap items-center gap-2 font-mono text-sm text-[var(--tier)]">
            {lecture.code}
            {lecture.labSession && " · Lab session"} <PremiumBadge tone="tier" premium={premium} />
            <span className="font-sans text-xs font-semibold uppercase tracking-[.2em] text-white/55">{tier.metal} batch</span>
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">
            <span className={TIER_TEXT}>{lecture.title}</span>
          </h1>
          <p className="mt-4 text-lg leading-8 text-white/75">{lecture.goals}.</p>
          <ul className="mt-5 flex flex-wrap gap-2 text-xs">
            {video?.durationSeconds && (
              <li className="inline-flex items-center gap-1.5 rounded-full bg-[rgb(var(--tier-rgb)/.12)] px-3 py-1.5 text-[var(--tier-light)]">
                <Clock size={13} /> {formatDuration(video.durationSeconds)} video
              </li>
            )}
            <li className="rounded-full bg-white/[.06] px-3 py-1.5 text-white/75">{level.title} level</li>
            <li className="rounded-full bg-white/[.06] px-3 py-1.5 text-white/75">Quiz and Lab exercise included</li>
            {free && <li className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-200">Free sample module</li>}
          </ul>
        </header>

        <section aria-label="Watch" className="ql-always-dark mt-8 grid min-h-[240px] place-items-center rounded-2xl bg-[#0b0906] p-8 text-center shadow-2xl shadow-[rgb(var(--tier-rgb)/.18)] sm:aspect-[21/9]">
          {video ? (
            <div className="flex flex-col items-center">
              <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[var(--tier-light)] to-[var(--tier-deep)] text-[var(--tier-ink)]">
                {premium ? <Lock size={24} /> : <Play size={26} fill="currentColor" className="ml-1" />}
              </span>
              <p className="mt-4 text-lg font-semibold text-white">
                {free ? "Free to watch with a QuantumLearn account" : premium ? `Part of ${offer!.title}` : "Watch it with a free QuantumLearn account"}
              </p>
              <p className="mt-1 text-sm text-white/60">
                {premium ? `${offer!.price} for 30 days opens every lecture, quiz, Lab exercise and certificate.` : "With chapters, notes, its quiz and the Lab exercise."}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link
                  href={signIn}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-6 py-3 text-sm font-semibold text-stone-950 shadow-lg shadow-amber-900/40 transition hover:from-amber-200 hover:to-yellow-400"
                >
                  <Play size={15} fill="currentColor" /> Sign in to watch
                </Link>
                {premium && (
                  <Link href="/pricing" className="inline-flex items-center gap-2 rounded-full bg-white/[.08] px-5 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/[.14]">
                    See plans <ArrowRight size={15} />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div>
              <CalendarClock className="mx-auto text-[var(--tier)]" size={30} />
              <p className="mt-3 text-lg font-semibold text-white">This lecture is being recorded</p>
              <p className="mt-1 text-sm text-white/65">It will appear here as soon as it is published.</p>
            </div>
          )}
        </section>

        <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-6">
            <section className="rounded-2xl bg-gradient-to-br from-[rgb(var(--tier-rgb)/.08)] to-white/[.03] p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Target size={18} className="text-[var(--tier)]" /> What you will learn</h2>
              <p className="mt-2 leading-7 text-white/80">{lecture.goals}.</p>
              <h2 className="mt-6 flex items-center gap-2 text-lg font-semibold"><FlaskConical size={18} className="text-[var(--tier)]" /> In the Quantum Lab</h2>
              <p className="mt-2 leading-7 text-white/80">
                {lecture.lab}. Every lecture ends with a graded quiz and a hands-on exercise in the QuantumLearn Quantum Lab, so you repeat each result yourself.
              </p>
            </section>
            {video && video.chapters.length > 0 && (
              <section className="rounded-2xl bg-white/[.035] p-6">
                <h2 className="flex items-center gap-2 text-lg font-semibold"><ListVideo size={18} className="text-[var(--tier)]" /> In this video</h2>
                <ol className="mt-3 space-y-1.5 text-sm">
                  {video.chapters.map((chapter) => (
                    <li key={`${chapter.t}-${chapter.title}`} className="flex gap-3">
                      <span className="w-12 shrink-0 font-mono text-[var(--tier-light)]">{clock(chapter.t)}</span>
                      <span className="text-white/80">{chapter.title}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            <nav aria-label="Lectures" className="grid gap-2 sm:grid-cols-2">
              {previous && (
                <Link href={`/masterclass/${previous.code}`} className="rounded-2xl bg-[rgb(var(--tier-rgb)/.06)] p-4 transition hover:bg-[rgb(var(--tier-rgb)/.12)]">
                  <span className="flex items-center gap-1 text-xs text-[var(--tier-light)]/75"><ArrowLeft size={13} /> Previous · {previous.code}</span>
                  <span className="mt-1 block text-sm font-semibold">{previous.title}</span>
                </Link>
              )}
              {next && (
                <Link href={`/masterclass/${next.code}`} className="rounded-2xl bg-[rgb(var(--tier-rgb)/.06)] p-4 transition hover:bg-[rgb(var(--tier-rgb)/.12)]">
                  <span className="flex items-center gap-1 text-xs text-[var(--tier-light)]/75">Next · {next.code} <ArrowRight size={13} /></span>
                  <span className="mt-1 block text-sm font-semibold">{next.title}</span>
                </Link>
              )}
            </nav>
          </div>

          <aside className="rounded-2xl bg-white/[.035] p-5">
            <h2 className="text-sm font-semibold">
              Module {two(module.number)}: {module.title}
            </h2>
            <ol className="mt-3 space-y-1">
              {module.lectures.map((item) => (
                <li key={item.code}>
                  <Link
                    href={`/masterclass/${item.code}`}
                    aria-current={item.code === lecture.code ? "page" : undefined}
                    className={`flex gap-3 rounded-xl px-3 py-2 text-sm transition ${
                      item.code === lecture.code ? "bg-[rgb(var(--tier-rgb)/.14)] text-white" : "text-white/70 hover:bg-white/[.05] hover:text-white"
                    }`}
                  >
                    <span className="w-10 shrink-0 font-mono text-xs leading-5 text-[var(--tier)]">{item.code}</span>
                    <span>{item.title}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </div>
    </main>
  );
}
