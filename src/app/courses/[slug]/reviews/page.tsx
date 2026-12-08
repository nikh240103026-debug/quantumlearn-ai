import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Star } from "lucide-react";

import { CourseReviewForm } from "@/components/learning/CourseReviewForm";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { signInPath } from "@/lib/return-to";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Course reviews", robots: { index: false } };

const PAGE_SIZE = 20;

export default async function CourseReviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect(signInPath(`/courses/${encodeURIComponent((await params).slug)}/reviews`));

  const { slug } = await params;
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;

  const { data: course } = await supabase
    .from("courses")
    .select("id, title")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!course) notFound();

  const admin = createSupabaseAdminClient();
  const [reviews, mine, progress] = await Promise.all([
    admin
      .from("course_reviews")
      .select("id, user_id, rating, comment, updated_at")
      .eq("course_id", course.id)
      .is("hidden_at", null)
      .order("updated_at", { ascending: false })
      // One extra row says whether there is another page.
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    admin
      .from("course_reviews")
      .select("rating, comment, hidden_at")
      .eq("course_id", course.id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_progress")
      .select("lesson_id")
      .eq("user_id", user.id)
      .eq("course_id", course.id)
      .eq("completed", true)
      .limit(1),
  ]);

  const error = reviews.error ?? mine.error ?? progress.error;
  if (error) console.error("[COURSE_REVIEWS]", error);

  const shown = (reviews.data ?? []).slice(0, PAGE_SIZE);
  const hasMore = (reviews.data ?? []).length > PAGE_SIZE;

  const { data: profiles } = shown.length
    ? await admin
        .from("profiles")
        .select("id, full_name, username")
        .in("id", shown.map((review) => review.user_id))
    : { data: [] };

  const names = new Map(
    (profiles ?? []).map((profile) => [profile.id, profile.full_name || profile.username || "Learner"]),
  );

  const pageLink = "rounded-lg bg-white/[.06] px-4 py-2 text-sm text-white/75 transition hover:bg-white/[.12]";

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-28 sm:px-6">
        <Link href="/courses" className="inline-flex items-center gap-2 text-sm text-white/55 transition hover:text-white">
          <ArrowLeft size={15} /> Courses
        </Link>
        <h1 className="mt-6 text-4xl font-semibold tracking-[-0.04em]">{course.title} reviews</h1>

        {error ? (
          <p role="alert" className="mt-10 rounded-2xl bg-red-400/10 p-6 text-sm text-red-200">
            Reviews aren&apos;t available right now. Please try again later.
          </p>
        ) : (
          <>
            <div className="mt-8">
              {progress.data?.length || mine.data ? (
                <CourseReviewForm
                  courseId={String(course.id)}
                  initial={
                    mine.data && {
                      rating: mine.data.rating,
                      comment: mine.data.comment ?? "",
                      hidden: Boolean(mine.data.hidden_at),
                    }
                  }
                />
              ) : (
                <p className="rounded-2xl bg-white/[.04] p-6 text-sm text-white/55">
                  Complete at least one lesson to review this course.
                </p>
              )}
            </div>

            {shown.length === 0 ? (
              <p className="mt-8 text-center text-sm text-white/50">No reviews yet.</p>
            ) : (
              <ul className="mt-8 space-y-4">
                {shown.map((review) => (
                  <li key={review.id} className="rounded-2xl bg-white/[.04] p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{names.get(review.user_id) ?? "Learner"}</p>
                      <p className="flex items-center gap-1 text-sm text-white/70">
                        <Star size={14} strokeWidth={0} aria-hidden="true" className="fill-amber-300" />
                        {review.rating}<span className="sr-only"> out of 5</span>
                      </p>
                    </div>
                    {review.comment && (
                      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/65">
                        {review.comment}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {(page > 1 || hasMore) && (
              <nav aria-label="Review pages" className="mt-6 flex justify-between">
                {page > 1 ? <Link className={pageLink} href={`?page=${page - 1}`}>Newer</Link> : <span />}
                {hasMore && <Link className={pageLink} href={`?page=${page + 1}`}>Older</Link>}
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
