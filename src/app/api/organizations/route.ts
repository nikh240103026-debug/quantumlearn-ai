import { ApiFailure, limitRate, readBody, textField, unwrap, withUser } from "@/lib/api-route";
import { joinOrganization } from "@/lib/organizations";

export const dynamic = "force-dynamic";

// GET: my organizations.
export async function GET() {
  return withUser("ORGANIZATIONS", async ({ admin, user }) => {
    const mine = unwrap(await admin.from("organization_members").select("organization_id, role").eq("user_id", user.id)) ?? [];
    const groups = mine.length
      ? unwrap(await admin.from("organizations").select("id, name, license_until").in("id", mine.map((row) => row.organization_id))) ?? []
      : [];
    return {
      organizations: groups.map((group) => ({
        ...group,
        licensed: Boolean(group.license_until && Date.parse(group.license_until) > Date.now()),
        role: mine.find((row) => row.organization_id === group.id)?.role,
      })),
    };
  }, { allowDuringMaintenance: true });
}

// POST { code, agree }: join.
export async function POST(request: Request) {
  return withUser("ORGANIZATIONS", async (context) => {
    const { admin, user } = context;
    const body = await readBody(request);
    if (body.agree !== true) throw new ApiFailure("Please agree to share your progress first.", 400);
    await limitRate(context, "organization_join", 10, 600);
    const code = textField(body.code, "Code", 20).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const group = unwrap(await admin.from("organizations").select("id").eq("join_code", code).maybeSingle());
    if (!group) throw new ApiFailure("No organization has that code.", 404);
    await joinOrganization(admin, group.id, user.id);
  });
}
