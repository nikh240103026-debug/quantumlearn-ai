import { loadUserDetail } from "@/lib/admin-user-detail";
import { ApiFailure, UUID, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/*
 * GET /api/admin/users/[id]
 * Everything the user-detail view shows (profile, sign-in, two-factor,
 * activity counts, courses, tickets, orders, security events, audit
 * history), for the admin app. Same data as /admin/users/[id].
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAdmin("ADMIN_USER_DETAIL", async ({ adminSupabase, admin }) => {
    const { id } = await params;
    if (!UUID.test(id)) throw new ApiFailure("Pick a valid user.", 400);
    const data = await loadUserDetail(adminSupabase, id, admin.id);
    if (!data) throw new ApiFailure("User not found.", 404);
    return { user: data };
  });
}
