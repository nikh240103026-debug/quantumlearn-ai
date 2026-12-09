import Link from "next/link";
import { ChevronLeft, ChevronRight, EyeOff, MessageSquareText, Star } from "lucide-react";

import { AdminPage, Avatar, Badge, EmptyState, ErrorState, StatCard, StatGrid } from "@/components/admin/AdminUI";
import { ReviewVisibilityButton } from "@/components/admin/ReviewVisibilityButton";
import { requireAdmin } from "@/lib/admin";
import { fetchAllPages } from "@/lib/supabase-batch";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;
const STATUSES = ["all", "visible", "hidden"] as const;
type Status = (typeof STATUSES)[number];

type Params = { page?: string | string[]; status?: string | string[]; rating?: string | string[] };

// AdminUI's helpers are client functions; a server page can't call them.
function formatDate(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function href(params: { status: Status; rating: number | null; page?: number }) {
  const query = new URLSearchParams();
  if (params.status !== "all") query.set("status", params.status);
  if (params.rating) query.set("rating", String(params.rating));
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const text = query.toString();
  return text ? `/admin/reviews?${text}` : "/admin/reviews";
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-3.5 w-3.5 ${n <= rating ? "fill-amber-300 text-amber-300" : "text-white/15"}`} />
      ))}
    </span>
  );
}

/** Link-based tabs (this is a server page), styled like FilterTabs. */
function LinkTabs({ items }: { items: { label: string; href: string; active: boolean; count?: number }[] }) {
  return (
    <div className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-white/[.04] p-1">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${item.active ? "bg-white/[.12] text-white" : "text-white/50 hover:bg-white/[.06] hover:text-white/80"}`}
        >
          {item.label}
          {item.count !== undefined && <span className={`tabular-nums ${item.active ? "text-white/60" : "text-white/30"}`}>{item.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin();

  const params = await searchParams;
  const requested = Number(first(params.page));
  const page = Number.isInteger(requested) && requested > 0 ? requested : 1;
  const status: Status = STATUSES.includes(first(params.status) as Status) ? (first(params.status) as Status) : "all";
  const ratingParam = Number(first(params.rating));
  const rating = Number.isInteger(ratingParam) && ratingParam >= 1 && ratingParam <= 5 ? ratingParam : null;

  const admin = createSupabaseAdminClient();

  let query = admin
    .from("course_reviews")
    .select("id, user_id, course_id, rating, comment, hidden_at, created_at, updated_at", { count: "exact" });
  if (status === "visible") query = query.is("hidden_at", null);
  if (status === "hidden") query = query.not("hidden_at", "is", null);
  if (rating) query = query.eq("rating", rating);

  // Newest first by when the review was written: hiding a review must not
  // move it around the list.
  const [{ data, error, count }, all] = await Promise.all([
    query.order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    fetchAllPages<{ rating: number; hidden_at: string | null }>((from, to) =>
      admin.from("course_reviews").select("rating, hidden_at").order("id").range(from, to),
    ),
  ]);

  if (error) console.error("[ADMIN_REVIEWS]", error);

  const reviews = data ?? [];
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const everything = all.data ?? [];
  const visible = everything.filter((r) => !r.hidden_at);
  const hiddenCount = everything.length - visible.length;
  const average = visible.length ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length : null;
  const lowCount = visible.filter((r) => r.rating <= 2).length;

  const [profiles, courses] = reviews.length
    ? await Promise.all([
        admin.from("profiles").select("id, full_name, username").in("id", [...new Set(reviews.map((r) => r.user_id))]),
        admin.from("courses").select("id, title").in("id", [...new Set(reviews.map((r) => r.course_id))]),
      ])
    : [null, null];

  const names = new Map((profiles?.data ?? []).map((p) => [p.id, p.full_name || p.username || "Learner"]));
  const titles = new Map((courses?.data ?? []).map((c) => [c.id, c.title]));
  const pageLink = "inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs text-white/60 transition hover:bg-white/[.07] hover:text-white";

  return (
    <AdminPage title="Course reviews" description="Hidden reviews disappear for learners and don't count toward a course's rating.">
      <StatGrid cols={4}>
        <StatCard label="Reviews" value={everything.length} icon={<MessageSquareText className="h-4 w-4" />} tone="info" />
        <StatCard label="Average rating" value={average === null ? "—" : average.toFixed(1)} sub="Visible reviews only" icon={<Star className="h-4 w-4" />} tone="warning" />
        <StatCard label="Low ratings" value={lowCount} sub="1 or 2 stars, visible" tone="danger" />
        <StatCard label="Hidden" value={hiddenCount} icon={<EyeOff className="h-4 w-4" />} />
      </StatGrid>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <LinkTabs
          items={[
            { label: "All", href: href({ status: "all", rating }), active: status === "all", count: everything.length },
            { label: "Visible", href: href({ status: "visible", rating }), active: status === "visible", count: visible.length },
            { label: "Hidden", href: href({ status: "hidden", rating }), active: status === "hidden", count: hiddenCount },
          ]}
        />
        <LinkTabs
          items={[
            { label: "Any rating", href: href({ status, rating: null }), active: rating === null },
            ...[5, 4, 3, 2, 1].map((n) => ({ label: `${n}★`, href: href({ status, rating: n }), active: rating === n })),
          ]}
        />
      </div>

      {error ? (
        <ErrorState
          message={error.code === "PGRST205" ? "Reviews aren't set up yet. Run the notes_and_reviews migration in Supabase." : "Unable to load reviews. Refresh to try again."}
        />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="h-8 w-8" />}
          title={everything.length ? "No matching reviews" : "No reviews yet"}
          message={everything.length ? "Try another status or rating." : "Reviews learners leave on courses will show up here."}
        />
      ) : (
        <ul className="space-y-3">
          {reviews.map((review) => {
            const name = names.get(review.user_id) ?? "Learner";
            return (
              <li key={review.id} className={`flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-start sm:justify-between ${review.hidden_at ? "bg-white/[.02]" : "bg-white/[.035]"}`}>
                <div className="flex min-w-0 gap-3">
                  <Avatar name={name} size="sm" />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <Link href={`/admin/users/${review.user_id}`} className="font-medium text-white/90 transition hover:text-blue-200">{name}</Link>
                      <Stars rating={review.rating} />
                      {review.hidden_at && <Badge tone="danger">Hidden</Badge>}
                    </p>
                    <p className="mt-1 text-xs text-white/40">
                      <Link href={`/admin/courses?edit=${review.course_id}`} className="hover:text-white/70">{titles.get(review.course_id) ?? "Course"}</Link>
                      {" · "}
                      {formatDate(review.created_at)}
                      {review.updated_at && review.updated_at !== review.created_at && !review.hidden_at ? " · edited" : ""}
                    </p>
                    {review.comment ? (
                      <p className={`mt-3 whitespace-pre-wrap break-words text-sm leading-6 ${review.hidden_at ? "text-white/40" : "text-white/70"}`}>{review.comment}</p>
                    ) : (
                      <p className="mt-3 text-sm text-white/30">Rating only, no comment.</p>
                    )}
                  </div>
                </div>
                <ReviewVisibilityButton id={review.id} hidden={Boolean(review.hidden_at)} />
              </li>
            );
          })}
        </ul>
      )}

      {total > PAGE_SIZE && (
        <nav aria-label="Review pages" className="flex items-center justify-between text-xs text-white/45">
          <span className="tabular-nums">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(total, page * PAGE_SIZE)} of {total}
          </span>
          <div className="flex items-center gap-1">
            {page > 1 && <Link className={pageLink} href={href({ status, rating, page: page - 1 })}><ChevronLeft className="h-3.5 w-3.5" />Newer</Link>}
            <span className="px-2 tabular-nums">{page} / {totalPages}</span>
            {page < totalPages && <Link className={pageLink} href={href({ status, rating, page: page + 1 })}>Older<ChevronRight className="h-3.5 w-3.5" /></Link>}
          </div>
        </nav>
      )}
    </AdminPage>
  );
}
