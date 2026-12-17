import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Crown, Lock } from "lucide-react";

import { EnrollButton } from "@/components/learning/EnrollButton";
import { PremiumLink, PremiumOnArrival } from "@/components/premium/PremiumLink";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Courses",
  description: "Browse quantum computing courses, enroll and track your progress.",
};

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ unlock?: string | string[] }> }) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Visitors see the public course and lesson list, with a sign-up prompt.
  if (!user) redirect("/lessons?from=courses");

  // ?unlock=<course id>: a locked lesson sent the learner here, so offer its course.
  const unlock = (await searchParams).unlock;
  const admin = createSupabaseAdminClient();
  const [courses, lessons, progress, enrollments, ratings, forSale] = await Promise.all([
    supabase
      .from("courses")
      .select("id, slug, title, description, level")
      .eq("is_published", true)
      .order("created_at"),
    supabase
      .from("lessons")
      .select("id, course_id, title, slug, duration_minutes")
      .eq("is_published", true)
      .order("order_index"),
    supabase
      .from("user_progress")
      .select("lesson_id")
      .eq("user_id", user.id)
      .eq("completed", true),
    supabase.from("course_enrollments").select("course_id").eq("user_id", user.id),
    admin.rpc("course_rating_summary"),
    admin.from("products").select("id, course_id").eq("active", true).eq("kind", "course"),
  ]);

  for (const [name, result] of Object.entries({ courses, lessons, progress, enrollments, ratings })) {
    if (result.error) console.error(`[COURSES] ${name}:`, result.error);
  }

  const failed = Boolean(courses.error || lessons.error || progress.error);
  const done = new Set((progress.data ?? []).map((row) => String(row.lesson_id)));
  const joined = new Set((enrollments.data ?? []).map((row) => String(row.course_id)));

  const ratingByCourse = new Map(
    ((ratings.data ?? []) as { course_id: string; average: number; total: number }[]).map(
      (row) => [row.course_id, row],
    ),
  );

  const items = (courses.data ?? [])
    .map((course) => {
      const own = (lessons.data ?? []).filter((lesson) => lesson.course_id === course.id);
      const completed = own.filter((lesson) => done.has(String(lesson.id))).length;

      return {
        ...course,
        total: own.length,
        completed,
        minutes: own.reduce((sum, lesson) => sum + (lesson.duration_minutes ?? 0), 0),
        percent: own.length ? Math.round((completed / own.length) * 100) : 0,
        next: own.find((lesson) => !done.has(String(lesson.id))) ?? own[0],
        // The database hides the lessons of a course this learner must buy.
        locked: own.length === 0 && (forSale.data ?? []).some((row) => row.course_id === course.id),
        productId: (forSale.data ?? []).find((row) => row.course_id === course.id)?.id as string | undefined,
        enrolled: joined.has(String(course.id)),
      };
    })
    .sort((a, b) => Number(b.enrolled) - Number(a.enrolled));

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-5xl px-4 pb-24 pt-28 sm:px-6 lg:px-8">
        <h1 className="text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Courses</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-white/60">
          Enroll to keep a course on your list. Finish every lesson and pass the final test to earn the certificate.
        </p>

        {failed ? (
          <p role="alert" className="mt-10 rounded-2xl bg-red-400/10 p-6 text-sm text-red-200">
            Courses couldn&apos;t be loaded. Please refresh the page.
          </p>
        ) : items.length === 0 ? (
          <p className="mt-10 rounded-2xl bg-white/[.04] p-10 text-center text-sm text-white/50">
            No courses are published yet.
          </p>
        ) : (
          <ul className="mt-10 space-y-5">
            {typeof unlock === "string" && items.some((course) => course.locked && String(course.id) === unlock) && (
              <PremiumOnArrival
                request={{
                  kind: "course",
                  courseId: unlock,
                  reason: `That lesson is part of ${items.find((course) => String(course.id) === unlock)?.title ?? "a premium course"}. Buy the course once to open every lesson.`,
                }}
              />
            )}
            {items.map((course) => (
              <li key={course.id} className="rounded-2xl bg-white/[.04] p-6 sm:p-8">
                <p className="text-xs text-white/45">
                  {[
                    course.level,
                    course.locked ? "Paid course" : `${course.total} ${course.total === 1 ? "lesson" : "lessons"}`,
                    course.minutes > 0 && `${course.minutes} min`,
                    course.enrolled && "Enrolled",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <h2 className="mt-2 flex flex-wrap items-center gap-2.5 text-2xl font-semibold tracking-tight">
                  {course.title}
                  {course.locked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-300 to-fuchsia-400 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-stone-950">
                      <Crown size={11} strokeWidth={2.5} aria-hidden="true" /> Premium
                    </span>
                  )}
                </h2>
                {course.description && (
                  <p className="mt-3 max-w-3xl text-sm leading-6 text-white/55">{course.description}</p>
                )}

                {(course.enrolled || course.completed > 0) && (
                  <div className="mt-6">
                    <p className="mb-2 text-xs text-white/50">
                      {course.completed} of {course.total} lessons complete
                    </p>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-white/10"
                      role="progressbar"
                      aria-valuenow={course.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${course.title} progress`}
                    >
                      <div className="h-full rounded-full bg-blue-500" style={{ width: `${course.percent}%` }} />
                    </div>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-start gap-3">
                  {course.next && (
                    <Link
                      href={`/learn/${encodeURIComponent(course.next.slug)}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
                    >
                      {course.percent === 100 ? "Review" : course.completed > 0 ? "Continue" : "Start learning"}
                      <ArrowRight size={15} />
                    </Link>
                  )}
                  {!ratings.error && (
                    <Link
                      href={`/courses/${encodeURIComponent(course.slug)}/reviews`}
                      className="rounded-lg bg-white/[.06] px-5 py-2.5 text-sm text-white/75 transition hover:bg-white/[.12] hover:text-white"
                    >
                      {ratingByCourse.has(course.id)
                        ? `★ ${Number(ratingByCourse.get(course.id)?.average).toFixed(1)} (${ratingByCourse.get(course.id)?.total})`
                        : "Reviews"}
                    </Link>
                  )}
                  {course.locked && (
                    <PremiumLink
                      href={course.productId ? `/checkout/${course.productId}` : "/pricing"}
                      request={{ kind: "course", courseId: String(course.id), reason: `${course.title} is a premium course. Buy it once to open every lesson and earn its certificate.` }}
                      className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-violet-400 to-fuchsia-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition hover:brightness-110"
                    >
                      <Lock size={14} aria-hidden="true" /> Unlock course
                    </PremiumLink>
                  )}
                  {!enrollments.error && !course.locked && (
                    <EnrollButton courseId={String(course.id)} enrolled={course.enrolled} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
