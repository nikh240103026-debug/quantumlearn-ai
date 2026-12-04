import "server-only";

import { ApiFailure, unwrap, type ApiContext } from "@/lib/api-route";

export async function requireManager({ admin, user }: ApiContext, organizationId: string) {
  const member = unwrap(
    await admin
      .from("organization_members")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("user_id", user.id)
      .maybeSingle(),
  );
  if (member?.role !== "manager") throw new ApiFailure("Organization not found.", 404);
}

export async function joinOrganization(admin: ApiContext["admin"], organizationId: string, userId: string) {
  const result = unwrap(await admin.rpc("join_organization", { p_organization_id: organizationId, p_user_id: userId }));
  if (result === "full") throw new ApiFailure("All places are taken. Ask your college for more.", 409);
  if (result === "missing") throw new ApiFailure("No organization has that code.", 404);
}

export type ReportRow = {
  user_id: string;
  role: string;
  full_name: string;
  email: string;
  joined_at: string;
  last_active: string | null;
  lessons: number;
  quiz_percent: number | null;
  tests_passed: number;
  certificates: number;
};
