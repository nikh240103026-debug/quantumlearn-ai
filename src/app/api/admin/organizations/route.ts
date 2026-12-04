import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, dateField, idField, readBody, textField, unwrap, wholeNumber, withAdmin } from "@/lib/api-route";
import { newJoinCode } from "@/lib/classes";

export const dynamic = "force-dynamic";

// The whole last day counts.
function licenseEnd(value: unknown): string | null {
  const day = dateField(value);
  return day && `${day}T23:59:59Z`;
}

export async function GET() {
  return withAdmin("ADMIN_ORGANIZATIONS", async ({ adminSupabase: db }) => {
    const [groups, platforms] = await Promise.all([
      db.from("organizations").select("*, organization_members(count)").order("created_at"),
      db.from("lti_platforms").select("id, organization_id, name, issuer, client_id, deployment_id").order("created_at"),
    ]);
    return {
      organizations: (unwrap(groups) ?? []).map(({ organization_members, ...group }) => ({
        ...group,
        members: organization_members?.[0]?.count ?? 0,
      })),
      platforms: unwrap(platforms) ?? [],
    };
  });
}

export async function POST(request: Request) {
  return withAdmin("ADMIN_ORGANIZATIONS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const row = {
      name: textField(body.name, "Name", 120),
      seats: wholeNumber(body.seats, "Places", 1, 100_000),
      license_until: licenseEnd(body.licenseUntil),
      join_code: newJoinCode(),
    };
    const created = unwrap(await db.from("organizations").insert(row).select("id").single());
    await writeAdminAuditLog({ supabase, action: "organization.created", resourceType: "organization", resourceId: created?.id });
  });
}

// PATCH { id, seats, licenseUntil } or { id, managerEmail }.
export async function PATCH(request: Request) {
  return withAdmin("ADMIN_ORGANIZATIONS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const id = idField(body.id);

    if ("managerEmail" in body) {
      const userId = unwrap(await db.rpc("user_id_by_email", { p_email: textField(body.managerEmail, "Email", 254) }));
      if (!userId) throw new ApiFailure("No confirmed account uses that email.", 404);
      unwrap(await db.from("organization_members").upsert({ organization_id: id, user_id: userId, role: "manager" }));
      await writeAdminAuditLog({ supabase, action: "organization.manager_added", resourceType: "organization", resourceId: id, metadata: { userId } });
      return;
    }

    unwrap(
      await db
        .from("organizations")
        .update({ seats: wholeNumber(body.seats, "Places", 1, 100_000), license_until: licenseEnd(body.licenseUntil) })
        .eq("id", id),
    );
    await writeAdminAuditLog({ supabase, action: "organization.updated", resourceType: "organization", resourceId: id });
  });
}

export async function DELETE(request: Request) {
  return withAdmin("ADMIN_ORGANIZATIONS", async ({ adminSupabase: db, supabase }) => {
    const id = idField(new URL(request.url).searchParams.get("id"));
    unwrap(await db.from("organizations").delete().eq("id", id));
    await writeAdminAuditLog({ supabase, action: "organization.deleted", resourceType: "organization", resourceId: id });
  });
}
