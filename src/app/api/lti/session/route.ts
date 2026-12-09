import { ApiFailure, readBody, unwrap, withUser } from "@/lib/api-route";
import { scoresEnabled } from "@/lib/lti";
import { getLaunch } from "@/lib/lti-launch";
import { joinOrganization } from "@/lib/organizations";

export const dynamic = "force-dynamic";

async function linkedUser(admin: Parameters<typeof joinOrganization>[0], launch: { platform_id: string; sub: string }) {
  const link = unwrap(
    await admin.from("lti_links").select("user_id").eq("platform_id", launch.platform_id).eq("sub", launch.sub).maybeSingle(),
  );
  return link?.user_id ?? null;
}

// GET ?id: what was opened, and whether my account is connected.
export async function GET(request: Request) {
  return withUser("LTI_SESSION", async (context) => {
    const launch = await getLaunch(context, new URL(request.url).searchParams.get("id"));
    const owner = await linkedUser(context.admin, launch);
    const connected = owner === context.user.id;
    if (connected && !launch.user_id) {
      unwrap(await context.admin.from("lti_launches").update({ user_id: owner }).eq("id", launch.id).is("user_id", null));
    }
    return {
      email: context.user.email,
      organization: launch.platform.organizations.name,
      connected,
      otherAccount: Boolean(owner) && !connected,
      target: launch.target,
      canSendScore: connected && Boolean(launch.lineitem) && launch.target !== "/dashboard" && scoresEnabled(),
    };
  }, { allowDuringMaintenance: true });
}

// POST { id, agree }: connect my account to this LMS user.
export async function POST(request: Request) {
  return withUser("LTI_SESSION", async (context) => {
    const { admin, user } = context;
    const body = await readBody(request);
    if (body.agree !== true) throw new ApiFailure("Please agree first.", 400);
    const launch = await getLaunch(context, body.id);

    await joinOrganization(admin, launch.platform.organization_id, user.id);
    unwrap(
      await admin
        .from("lti_links")
        .upsert({ platform_id: launch.platform_id, sub: launch.sub, user_id: user.id }, { onConflict: "platform_id,sub", ignoreDuplicates: true }),
    );
    if ((await linkedUser(admin, launch)) !== user.id) {
      throw new ApiFailure("Your college account is connected to a different QuantumLearn account.", 409);
    }
    unwrap(await admin.from("lti_launches").update({ user_id: user.id }).eq("id", launch.id));
  });
}
