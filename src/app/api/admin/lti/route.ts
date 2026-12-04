import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, httpsField, idField, readBody, textField, unwrap, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

// POST: connect an organization's LMS (Moodle, Canvas, ...).
export async function POST(request: Request) {
  return withAdmin("ADMIN_LTI", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const { data, error } = await db
      .from("lti_platforms")
      .insert({
        organization_id: idField(body.organizationId),
        name: textField(body.name, "Name", 120),
        // Compared exactly, so it must be stored as the LMS writes it.
        issuer: (httpsField(body.issuer, "Issuer"), textField(body.issuer, "Issuer", 500)),
        client_id: textField(body.clientId, "Client ID", 200),
        deployment_id: textField(body.deploymentId, "Deployment ID", 255),
        auth_url: httpsField(body.authUrl, "Login address").href,
        token_url: httpsField(body.tokenUrl, "Token address").href,
        jwks_url: httpsField(body.jwksUrl, "Keyset address").href,
      })
      .select("id")
      .single();
    if (error?.code === "23505") throw new ApiFailure("That LMS is already connected.", 409);
    if (error) throw error;
    await writeAdminAuditLog({ supabase, action: "lti.connected", resourceType: "lti_platform", resourceId: data.id });
  });
}

export async function DELETE(request: Request) {
  return withAdmin("ADMIN_LTI", async ({ adminSupabase: db, supabase }) => {
    const id = idField(new URL(request.url).searchParams.get("id"));
    unwrap(await db.from("lti_platforms").delete().eq("id", id));
    await writeAdminAuditLog({ supabase, action: "lti.disconnected", resourceType: "lti_platform", resourceId: id });
  });
}
