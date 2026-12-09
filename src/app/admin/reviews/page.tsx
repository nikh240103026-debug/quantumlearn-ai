import Link from "next/link";

import { AdminPage } from "@/components/admin/AdminUI";
import { ReviewVisibilityButton } from "@/components/admin/ReviewVisibilityButton";
import { requireAdmin } from "@/lib/admin";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  await requireAdmin();

  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("course_reviews")
    .select("id, user_id, course_id, rating, comment, hidden_at, updated_at")
    .order("updated_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (error) console.error("[ADMIN_REVIEWS]", error);

  const reviews = (data ?? []).slice(0, PAGE_SIZE);
  const hasMore = (data ?? []).length > PAGE_SIZE;

  const [profiles, courses] = reviews.length
    ? await Promise.all([
        admin.from("profiles").select("id, full_name, username").in("id", reviews.map((r) => r.user_id)),
        admin.from("courses").select("id, title").in("id", reviews.map((r) => r.course_id)),
      ])
    : [null, null];

  const names = new Map((profiles?.data ?? []).map((p) => [p.id, p.full_name || p.username || "Learner"]));
  const titles = new Map((courses?.data ?? []).map((c) => [c.id, c.title]));
  const pageLink = "rounded-lg bg-white/[.06] px-4 py-2 text-xs text-white/75 transition hover:bg-white/[.12]";

  return (
    <AdminPage title="Reviews" description="Hidden reviews disappear for learners and don't count toward the rating.">
      {error ? (
        <p role="alert" className="rounded-xl bg-red-400/10 p-4 text-sm text-red-200">
          {error.code === "PGRST205"
            ? "Reviews aren't set up yet. Run the notes_and_reviews migration in Supabase."
            : "Unable to load reviews."}
        </p>
      ) : reviews.length === 0 ? (
        <p className="rounded-xl bg-white/[.03] py-14 text-center text-sm text-white/45">No reviews.</p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="flex items-start justify-between gap-4 rounded-xl bg-white/[.04] p-4">
              <div className="min-w-0">
                <p className="text-sm text-white">
                  <Link href={`/admin/users/${review.user_id}`} className="font-medium transition hover:text-violet-300">
                    {names.get(review.user_id) ?? "Learner"}
                  </Link>{" "}
                  · {review.rating}/5{review.hidden_at && " · Hidden"}
                </p>
                <p className="mt-1 text-xs text-white/45">{titles.get(review.course_id) ?? "Course"}</p>
                {review.comment && (
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-white/65">{review.comment}</p>
                )}
              </div>
              <ReviewVisibilityButton id={review.id} hidden={Boolean(review.hidden_at)} />
            </li>
          ))}
        </ul>
      )}

      {(page > 1 || hasMore) && (
        <nav aria-label="Review pages" className="mt-5 flex justify-between">
          {page > 1 ? <Link className={pageLink} href={`?page=${page - 1}`}>Newer</Link> : <span />}
          {hasMore && <Link className={pageLink} href={`?page=${page + 1}`}>Older</Link>}
        </nav>
      )}
    </AdminPage>
  );
}
