import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";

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
