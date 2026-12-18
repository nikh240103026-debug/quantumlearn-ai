import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, Target } from "lucide-react";

import { LectureLab } from "@/components/masterclass/LectureLab";
import { LectureQuiz } from "@/components/masterclass/LectureQuiz";
import { LectureRoom } from "@/components/masterclass/LectureRoom";
import { LectureShell } from "@/components/masterclass/LectureShell";
import { railTarget, type SectionId } from "@/lib/masterclass-sections";
import { PassOffer } from "@/components/masterclass/PassOffer";
import { LockedVideo } from "@/components/premium/LockedVideo";
import { PremiumBadge } from "@/components/masterclass/PremiumBadge";
import { PublicLecture } from "@/components/masterclass/PublicLecture";
import { ageBlocks, getAgeStatus } from "@/lib/age-gate";
import { price } from "@/lib/billing-format";
import { findLecture, formatDuration, isComplete, isFreeLecture, LEVELS, MASTERCLASS_TITLE } from "@/lib/masterclass";
import { getLab, getQuiz } from "@/lib/masterclass-grading";
import { getAccess, getProgress, getVideo } from "@/lib/masterclass-server";
import { TIER_TEXT, TIERS, tierStyle } from "@/lib/masterclass-tiers";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { readEntries } from "@/lib/video-notes";
import { signInPath } from "@/lib/return-to";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = findLecture((await params).code);
  if (!found) return { title: MASTERCLASS_TITLE, robots: { index: false } };
  const { lecture, module } = found;
  // Recorded lectures are worth finding in search; ones still being recorded aren't yet.
  const recorded = Boolean(await getVideo(lecture.code));
  const title = `${lecture.title}: ${MASTERCLASS_TITLE} lecture ${lecture.code}`;
  const description = `${lecture.goals}. A video lecture of the ${MASTERCLASS_TITLE}, module ${module.number} (${module.title}), with a graded quiz and a Quantum Lab exercise: ${lecture.lab}.`;
  const path = `/masterclass/${lecture.code}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "video.other", title, description, url: path },
    robots: { index: recorded, follow: true },
  };
}

export default async function LecturePage({ params }: Props) {
  const found = findLecture((await params).code);
  if (!found) notFound();
  const { lecture, module, previous, next } = found;

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  // Visitors and search engines see what the lecture teaches, and the way in.
  if (!user) {
    const [video, access] = await Promise.all([getVideo(lecture.code), getAccess(null)]);
    return (
      <PublicLecture
        lecture={lecture}
        module={module}
        previous={previous}
        next={next}
        video={video}
        offer={access.product ? { title: access.product.title, price: price(access.product.amount_paise) } : null}
        signIn={signInPath(`/masterclass/${encodeURIComponent(lecture.code)}`)}
      />
    );
  }
  if (ageBlocks(await getAgeStatus(user.id))) redirect("/age-check");

  const [stored, access, progressMap] = await Promise.all([getVideo(lecture.code), getAccess(user.id), getProgress(supabase, user.id)]);
  const free = isFreeLecture(lecture.code);
  // Once the pass is on sale, everything but the free module needs it: the video too.
  const extras = free || access.open;
  const locked = Boolean(stored) && !extras;
  // A locked lecture's video never reaches the page.
  const video = locked ? null : stored;
  const progress = progressMap.get(lecture.code);
  const quiz = getQuiz(lecture.code);
  const lab = getLab(lecture.code);
  const level = LEVELS.find((item) => item.id === lecture.level)!;
  const tier = TIERS[lecture.level];

  let saved = null;
  if (video) {
    const { data, error } = await supabase.from("video_notes").select("entries").eq("user_id", user.id).eq("video_id", video.youtubeId).maybeSingle();
    if (error) console.error("[MASTERCLASS] notes:", error);
    // null: couldn't be read, so nothing may overwrite what is stored.
    saved = error ? null : readEntries(data?.entries);
  }

  // What the bar on the right can reach, in page order.
  const sections: { id: SectionId; label: string }[] = [
    ...(video
      ? [
          { id: "video" as const, label: "Video" },
          ...(video.chapters.length ? [{ id: "chapters" as const, label: "Chapters" }] : []),
          { id: "comments" as const, label: "Comments & doubts" },
          { id: "notes" as const, label: "My notes" },
        ]
      : locked
        ? [{ id: "video" as const, label: "Video" }]
        : []),
    ...(extras && quiz.length ? [{ id: "quiz" as const, label: "Lecture quiz" }] : []),
    ...(extras && lab ? [{ id: "lab" as const, label: "Lab exercise" }] : []),
    { id: "about", label: "In this lecture" },
  ];

  return (
    <main className="min-h-screen bg-[#05070d] bg-[radial-gradient(ellipse_at_top,rgb(var(--tier-rgb)/.16),transparent_55%)] text-white" style={tierStyle(lecture.level)}>
      <LectureShell sections={sections} style={tierStyle(lecture.level)}>
      <div className="mx-auto max-w-[1500px] px-4 pb-24 pt-5 sm:px-6 md:pr-16 lg:px-8 lg:pr-16">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/65">
          <Link href="/masterclass" className="inline-flex items-center gap-1.5 text-[var(--tier-light)] transition hover:text-white"><ArrowLeft size={15} /> Quantum Lab Masterclass</Link>
          <span aria-hidden>/</span>
          <Link href={`/masterclass?module=${module.number}#module-${module.number}`} className="transition hover:text-white">{level.title} batch · Module {String(module.number).padStart(2, "0")} · {module.title}</Link>
        </nav>

        <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-mono text-sm text-[var(--tier)]">
              {lecture.code}{lecture.labSession && " · Lab session"} <PremiumBadge tone="tier" premium={Boolean(access.product) && !free} />
              <span className="font-sans text-xs font-semibold uppercase tracking-[.2em] text-white/55">{tier.metal} batch</span>
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl"><span className={TIER_TEXT}>{lecture.title}</span></h1>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {stored?.durationSeconds && <span className="rounded-full bg-[rgb(var(--tier-rgb)/.12)] px-3 py-1.5 text-[var(--tier-light)]">{formatDuration(stored.durationSeconds)}</span>}
            {free && <span className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-200">Free sample module</span>}
            {extras && isComplete(progress) && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-200"><CheckCircle2 size={13} /> Lecture complete</span>}
          </div>
        </header>

        <div className="mt-5">
          {video ? (
            <LectureRoom
              userId={user.id}
              code={lecture.code}
              title={lecture.title}
              youtubeId={video.youtubeId}
              chapters={video.chapters}
              durationSeconds={video.durationSeconds}
              saved={saved}
              track={extras}
              watched={Boolean(progress?.watched)}
              next={next ? { href: `/masterclass/${next.code}`, title: next.title } : undefined}
            />
          ) : locked ? (
            <div {...railTarget("video")} className="scroll-mt-24">
              <LockedVideo code={lecture.code} title={lecture.title} duration={stored?.durationSeconds ? formatDuration(stored.durationSeconds) : undefined} />
            </div>
          ) : (
            <div className="grid min-h-[220px] w-full place-items-center rounded-2xl sm:aspect-[21/9] bg-gradient-to-br from-[rgb(var(--tier-rgb)/.14)] to-white/[.03] p-6 text-center">
              <div>
                <CalendarClock className="mx-auto text-[var(--tier)]" size={30} />
                <p className="mt-3 text-lg font-semibold">This lecture is being recorded</p>
                <p className="mt-1 text-sm text-white/70">It will appear here as soon as it is published.</p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="min-w-0 space-y-6">
            {extras ? (
              <>
                {quiz.length > 0 && (
                  <div {...railTarget("quiz")} className="scroll-mt-24 rounded-2xl">
                    <LectureQuiz key={`quiz-${lecture.code}`} code={lecture.code} questions={quiz} passedBefore={Boolean(progress?.quizPassed)} best={progress?.quizBest ?? null} />
                  </div>
                )}
                {lab && (
                  <div {...railTarget("lab")} className="scroll-mt-24 rounded-2xl">
                    <LectureLab key={`lab-${lecture.code}`} code={lecture.code} lab={lab} passedBefore={Boolean(progress?.labPassed)} />
                  </div>
                )}
                {quiz.length === 0 && !lab && (
                  <p className="rounded-2xl bg-[rgb(var(--tier-rgb)/.06)] p-6 text-sm leading-6 text-white/75">The quiz and lab exercise for this lecture are being written. They will appear here with the video.</p>
                )}
              </>
            ) : (
              access.product && (
                <PassOffer
                  compact
                  signedIn
                  product={{ id: access.product.id, kind: access.product.kind, title: access.product.title, price: price(access.product.amount_paise), days: access.product.days }}
                />
              )
            )}
          </div>

          <aside className="space-y-4">
            <section {...railTarget("about")} className="scroll-mt-24 rounded-2xl bg-gradient-to-br from-[rgb(var(--tier-rgb)/.08)] to-white/[.03] p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Target size={16} className="text-[var(--tier)]" /> In this lecture</h2>
              <p className="mt-2 text-sm leading-6 text-white/80">{lecture.goals}.</p>
              <h3 className="mt-4 text-xs font-semibold uppercase tracking-[.16em] text-[var(--tier-light)]/70">In the Lab</h3>
              <p className="mt-1 text-sm leading-6 text-white/80">{lecture.lab}.</p>
            </section>
            <nav aria-label="Lectures" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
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
            {video && (
              <p className="px-1 text-xs leading-5 text-white/55">
                Video on the QuantumLearn AI YouTube channel ·{" "}
                <a href={`https://www.youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noopener noreferrer" className="underline">Watch on YouTube</a>. Playing it uses YouTube under its{" "}
                <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline">Terms of Service</a>.
              </p>
            )}
          </aside>
        </div>
      </div>
      </LectureShell>
    </main>
  );
}
