import { NextResponse } from "next/server";

import { adminErrorResponse, requireAdminApi, writeAdminAuditLog } from "@/lib/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// PATCH { id, hidden }
export async function PATCH(request: Request) {
  try {
    const { supabase, adminSupabase } = await requireAdminApi();
    const body = await request.json();

    if (typeof body?.id !== "string" || !UUID.test(body.id) || typeof body.hidden !== "boolean") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { data, error } = await adminSupabase
      .from("course_reviews")
      .update({ hidden_at: body.hidden ? new Date().toISOString() : null })
      .eq("id", body.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Review not found." }, { status: 404 });

    await writeAdminAuditLog({
      supabase,
      action: body.hidden ? "course_review.hidden" : "course_review.shown",
      resourceType: "course_review",
      resourceId: body.id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return adminErrorResponse(error, "Unable to update the review.", "[ADMIN_REVIEWS]");
  }
}
