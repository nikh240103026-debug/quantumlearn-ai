import { randomInt } from "node:crypto";

import { ApiFailure, limitRate, readBody, textField, unwrap, withUser } from "@/lib/api-route";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const NEW_ACCOUNT_MS = 30 * 24 * 60 * 60 * 1000;

// GET: my invitation link and how many people joined with it.
export async function GET() {
  return withUser("INVITE", async ({ admin, user }) => {
    let row = unwrap(await admin.from("invite_codes").select("code").eq("user_id", user.id).maybeSingle());

    for (let attempt = 0; !row && attempt < 4; attempt++) {
      const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
      const { error } = await admin.from("invite_codes").insert({ user_id: user.id, code });
      if (error && error.code !== "23505") throw error;
      row = unwrap(await admin.from("invite_codes").select("code").eq("user_id", user.id).maybeSingle());
    }
    if (!row) throw new Error("No free invite code");

    const { count, error } = await admin
      .from("referrals")
      .select("referred_id", { count: "exact" })
      .eq("referrer_id", user.id)
      .limit(1);
    if (error) throw error;

    return { code: row.code, link: `${site.url}/signup?ref=${row.code}`, joined: count ?? 0 };
  }, { allowDuringMaintenance: true });
}

// POST { code }: I signed up with somebody's link. Once, for new accounts.
export async function POST(request: Request) {
  return withUser("INVITE", async (context) => {
    const { admin, user } = context;
    await limitRate(context, "invite_claim", 10, 3600);
    const code = textField((await readBody(request)).code, "Code", 20).toUpperCase();

    if (Date.now() - Date.parse(user.created_at) > NEW_ACCOUNT_MS) {
      throw new ApiFailure("Invitations are for new accounts.", 400);
    }
    const owner = unwrap(await admin.from("invite_codes").select("user_id").eq("code", code).maybeSingle());
    if (!owner || owner.user_id === user.id) throw new ApiFailure("That invitation isn't valid.", 400);

    const { error } = await admin.from("referrals").insert({ referred_id: user.id, referrer_id: owner.user_id });
    if (error && error.code !== "23505") throw error;
  });
}
