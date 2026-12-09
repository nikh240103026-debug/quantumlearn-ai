import { NextResponse, type NextRequest } from "next/server";

import { adminErrorResponse, requireAdminApi, writeAdminAuditLog } from "@/lib/admin";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/*
 * POST /api/admin/users/[id]/sessions
 *
 * Signs the user out on every device by deleting their sessions
 * (revoke_user_sessions, service role only). They can sign in again
 * straight away; use suspension to stop that.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { supabase, adminSupabase, admin } = await requireAdminApi();
    const { id } = await params;

    if (!UUID.test(id)) {
      return NextResponse.json({ error: "Pick a valid user." }, { status: 400 });
    }

    if (id === admin.id) {
      return NextResponse.json(
        { error: "This would sign you out too. Use Settings to sign out your own devices." },
        { status: 400 },
      );
    }

    const { data: authData, error: authError } = await adminSupabase.auth.admin.getUserById(id);
    if (authError || !authData.user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const { error } = await adminSupabase.rpc("revoke_user_sessions", { p_user_id: id });
    if (error) throw new Error(`revoke_user_sessions failed: ${error.message}`);

    await writeAdminAuditLog({
      supabase,
      action: "user.sessions_revoked",
      resourceType: "user",
      resourceId: id,
      metadata: { changedBy: admin.id },
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      userAgent: request.headers.get("user-agent"),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return adminErrorResponse(error, "Unable to sign this user out.", "[ADMIN_USER_SESSIONS]");
  }
}
