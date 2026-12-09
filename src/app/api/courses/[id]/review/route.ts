import { NextResponse } from "next/server";

import { getAgeStatus, ageBlocks, AGE_MESSAGE } from "@/lib/age-gate";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { maintenancePause } from "@/lib/maintenance";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = { params: Promise<{ id: string }> };

async function identify({ params }: Context) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { id } = await params;

  return { supabase, user, courseId: UUID.test(id) ? id : null };
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

// GET: rating, newest reviews, and the learner's own (used by the mobile app).
export async function GET(_request: Request, context: Context) {
  const { supabase, user, courseId } = await identify(context);
  if (!user) return fail("Please sign in first.", 401);
  if (!courseId) return fail("Course not found.", 404);

  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .eq("is_published", true)
    .maybeSingle();
  if (!course) return fail("Course not found.", 404);

  const admin = createSupabaseAdminClient();
  const [reviews, mine, summary] = await Promise.all([
    admin
      .from("course_reviews")
      .select("id, user_id, rating, comment")
      .eq("course_id", courseId)
      .is("hidden_at", null)
      .order("updated_at", { ascending: false })
      .limit(20),
    admin
      .from("course_reviews")
      .select("rating, comment, hidden_at")
      .eq("course_id", courseId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.rpc("course_rating_summary"),
  ]);

  const error = reviews.error ?? mine.error ?? summary.error;
  if (error) {
    console.error("[REVIEW]", error);
    return fail("Reviews aren't available right now.", 500);
  }

  const rows = reviews.data ?? [];
  const { data: profiles } = rows.length
    ? await admin.from("profiles").select("id, full_name, username").in("id", rows.map((row) => row.user_id))
    : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.username || "Learner"]));
  const rating = (summary.data as { course_id: string; average: number; total: number }[]).find(
    (row) => row.course_id === courseId,
  );

  return NextResponse.json({
    average: rating ? Number(rating.average) : null,
    total: rating ? Number(rating.total) : 0,
    mine: mine.data && { rating: mine.data.rating, comment: mine.data.comment ?? "", hidden: Boolean(mine.data.hidden_at) },
    reviews: rows.map((row) => ({
      id: row.id,
      name: names.get(row.user_id) ?? "Learner",
      rating: row.rating,
      comment: row.comment,
    })),
  });
}

// PUT { rating, comment? }: one review per learner per course.
export async function PUT(request: Request, context: Context) {
  const { supabase, user, courseId } = await identify(context);
  if (!user) return fail("Please sign in first.", 401);

  const paused = await maintenancePause(user.id);
  if (paused) return paused;
  if (!courseId) return fail("Course not found.", 404);

  if (ageBlocks(await getAgeStatus(user.id))) return fail(AGE_MESSAGE, 403);

  let body: { rating?: unknown; comment?: unknown } | null = null;
  try {
    body = await request.json();
  } catch {
    // Rejected below.
  }

  const rating = body?.rating;
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return fail("Choose a rating from 1 to 5.", 400);
  }

  const comment = typeof body?.comment === "string" ? body.comment.trim() : "";
  if (comment.length > 1000) return fail("Reviews can be up to 1,000 characters.", 400);

  const [course, progress] = await Promise.all([
    supabase.from("courses").select("id").eq("id", courseId).eq("is_published", true).maybeSingle(),
    supabase
      .from("user_progress")
      .select("lesson_id")
      .eq("user_id", user.id)
      .eq("course_id", courseId)
      .eq("completed", true)
      .limit(1),
  ]);

  if (course.error || progress.error) {
    console.error("[REVIEW]", course.error ?? progress.error);
    return fail("Unable to save your review.", 500);
  }
  if (!course.data) return fail("Course not found.", 404);
  if (!progress.data.length) return fail("Complete at least one lesson before reviewing.", 403);

  const { error } = await createSupabaseAdminClient()
    .from("course_reviews")
    .upsert(
      {
        user_id: user.id,
        course_id: courseId,
        rating,
        comment: comment || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,course_id" },
    );

  if (error) {
    console.error("[REVIEW]", error);
    return fail("Unable to save your review.", 500);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: Context) {
  const { user, courseId } = await identify(context);
  if (!user) return fail("Please sign in first.", 401);

  const paused = await maintenancePause(user.id);
  if (paused) return paused;
  if (!courseId) return fail("Course not found.", 404);

  // A hidden review is kept, so deleting and reposting can't undo moderation.
  const { data, error } = await createSupabaseAdminClient()
    .from("course_reviews")
    .delete()
    .eq("user_id", user.id)
    .eq("course_id", courseId)
    .is("hidden_at", null)
    .select("id");

  if (error) {
    console.error("[REVIEW]", error);
    return fail("Unable to delete your review.", 500);
  }
  if (!data.length) return fail("This review can't be deleted.", 409);

  return NextResponse.json({ ok: true });
}
