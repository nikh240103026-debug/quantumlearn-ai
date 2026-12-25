import { ApiFailure, limitRate, readBody, unwrap, withUser } from "@/lib/api-route";
import { roleChoice } from "@/lib/designations";
import { requestRole } from "@/lib/role-requests";
import { isMissingTableError } from "@/lib/supabase-errors";

export const dynamic = "force-dynamic";

// The account's role and the latest request.
export async function GET() {
  return withUser("ROLE_REQUEST", async ({ admin, user, role }) => {
    const { data, error } = await admin
      .from("role_requests")
      .select("designation, organisation, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error && !isMissingTableError(error)) throw error;
    return { role, request: data ?? null };
  }, { allowDuringMaintenance: true });
}

// POST { designation, organisation? } asks an admin to change the role.
export async function POST(request: Request) {
  return withUser("ROLE_REQUEST", async (context) => {
    const { admin, user, role } = context;
    const body = await readBody(request);
    const choice = roleChoice(body.designation);
    if (!choice) throw new ApiFailure("Choose Student, Tutor or Researcher.", 400);
    if (role === "admin") throw new ApiFailure("You are an administrator already.", 400);
    if (choice.role === role) throw new ApiFailure(`Your account type is ${choice.name} already.`, 400);
    const organisation = typeof body.organisation === "string" ? body.organisation.trim() : "";
    if (organisation.length > 160) throw new ApiFailure("College or company can be up to 160 characters.", 400);
    await limitRate(context, "role_request", 5, 86400);

    try {
      await requestRole(admin, user, choice.name, organisation || null);
    } catch (error) {
      if (isMissingTableError(error)) throw new ApiFailure("Role requests aren't switched on yet. Please write to us in Support.", 503);
      throw error;
    }
    return { request: unwrap(await admin.from("role_requests").select("designation, organisation, status, created_at").eq("user_id", user.id).eq("status", "pending").maybeSingle()) };
  });
}
