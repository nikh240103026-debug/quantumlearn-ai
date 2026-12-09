import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";
import { fetchAllPages } from "@/lib/supabase-batch";

const PAGE_SIZE = 30;

/*
 * GET ?status=all|visible|hidden&rating=1..5&page=
 * Course reviews, newest first, with totals (same data as /admin/reviews).
 */
export async function GET(request: Request) {
  return withAdmin("ADMIN_REVIEWS", async ({ adminSupabase: db }) => {
    const sp = new URL(request.url).searchParams;
    const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));
    const status = ["visible", "hidden"].includes(sp.get("status") ?? "") ? sp.get("status") : "all";
    const ratingParam = Number(sp.get("rating"));
    const rating = Number.isInteger(ratingParam) && ratingParam >= 1 && ratingParam <= 5 ? ratingParam : null;

    let query = db
      .from("course_reviews")
      .select("id, user_id, course_id, rating, comment, hidden_at, created_at, updated_at", { count: "exact" });
    if (status === "visible") query = query.is("hidden_at", null);
    if (status === "hidden") query = query.not("hidden_at", "is", null);
    if (rating) query = query.eq("rating", rating);

    const [{ data, error, count }, all] = await Promise.all([
      query.order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
      fetchAllPages<{ rating: number; hidden_at: string | null }>((from, to) =>
        db.from("course_reviews").select("rating, hidden_at").order("id").range(from, to),
      ),
    ]);
    if (error) throw error;

    const reviews = data ?? [];
    const everything = all.data ?? [];
    const visible = everything.filter((r) => !r.hidden_at);
    const [profiles, courses] = reviews.length
      ? await Promise.all([
          db.from("profiles").select("id, full_name, username").in("id", [...new Set(reviews.map((r) => r.user_id))]),
          db.from("courses").select("id, title").in("id", [...new Set(reviews.map((r) => r.course_id))]),
        ])
      : [null, null];
    const names = new Map((profiles?.data ?? []).map((p) => [p.id, p.full_name || p.username || "Learner"]));
    const titles = new Map((courses?.data ?? []).map((c) => [c.id, c.title]));

    return {
      reviews: reviews.map((r) => ({ ...r, author_name: names.get(r.user_id) ?? "Deleted account", course_title: titles.get(r.course_id) ?? "Deleted course" })),
      stats: {
        total: everything.length,
        visible: visible.length,
        hidden: everything.length - visible.length,
        average: visible.length ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length : null,
        low: visible.filter((r) => r.rating <= 2).length,
      },
      pagination: { page, pageSize: PAGE_SIZE, total: count ?? 0, totalPages: Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE)) },
    };
  });
}

// PATCH { id, hidden }: hide a course review from learners, or show it again.
export async function PATCH(request: Request) {
  return withAdmin("ADMIN_REVIEWS", async ({ supabase, adminSupabase, admin }) => {
    const body = await readBody(request);
    if (typeof body.id !== "string" || !UUID.test(body.id) || typeof body.hidden !== "boolean") {
      throw new ApiFailure("Invalid request.", 400);
    }

    const { data: previous, error: lookupError } = await adminSupabase
      .from("course_reviews")
      .select("id, user_id, course_id, rating, hidden_at")
      .eq("id", body.id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!previous) throw new ApiFailure("Review not found. It may have been deleted.", 404);

    // Already in the wanted state: nothing to change or log.
    if (Boolean(previous.hidden_at) === body.hidden) return { success: true, hidden: body.hidden };

    const { data, error } = await adminSupabase
      .from("course_reviews")
      .update({ hidden_at: body.hidden ? new Date().toISOString() : null })
      .eq("id", body.id)
      .select("id, hidden_at")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiFailure("Review not found. It may have been deleted.", 404);

    await writeAdminAuditLog({
      supabase,
      action: body.hidden ? "course_review.hidden" : "course_review.shown",
      resourceType: "course_review",
      resourceId: body.id,
      previousData: { hidden_at: previous.hidden_at },
      newData: { hidden_at: data.hidden_at },
      metadata: { adminUserId: admin.id, courseId: previous.course_id, authorId: previous.user_id, rating: previous.rating },
    });

    return { success: true, hidden: body.hidden };
  });
}
