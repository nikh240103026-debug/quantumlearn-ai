import { createHash, randomInt } from "node:crypto";

import { ApiFailure, limitRate, readBody, textField, unwrap, withUser } from "@/lib/api-route";
import { notify } from "@/lib/notifications/notify";
import { recordActivity } from "@/lib/account/load";

export const dynamic = "force-dynamic";

const CODES = 8;
const LENGTH = 16;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const normalise = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hash = (userId: string, code: string) =>
  createHash("sha256").update(`${userId}:${normalise(code)}`).digest("hex");

// POST: replace my recovery codes. Needs a session that used two-factor.
export async function POST(request: Request) {
  return withUser(
    "RECOVERY_CODES",
    async (context) => {
      const { admin, supabase, user } = context;
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (data?.currentLevel !== "aal2") throw new ApiFailure("Enter your two-factor code first.", 403);
      await limitRate(context, "mfa_codes", 5, 3600);

      const codes = Array.from({ length: CODES }, () =>
        Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""),
      );
      unwrap(await admin.from("mfa_recovery_codes").delete().eq("user_id", user.id));
      unwrap(
        await admin
          .from("mfa_recovery_codes")
          .insert(codes.map((code) => ({ user_id: user.id, code_hash: hash(user.id, code) }))),
      );
      await recordActivity(context, request, "recovery_codes_created");
      return { codes: codes.map((code) => code.match(/.{4}/g)!.join("-")) };
    },
    // Account security works during maintenance too.
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}

// PUT { code }: use a code to turn two-factor off after losing the phone.
// The caller is already signed in with their password.
export async function PUT(request: Request) {
  return withUser(
    "RECOVERY_CODES",
    async (context) => {
      const { admin, user } = context;
      await limitRate(context, "mfa_recover", 5, 3600);
      const code = textField((await readBody(request)).code, "Recovery code", 40);

      const used = unwrap(
        await admin
          .from("mfa_recovery_codes")
          .delete()
          .eq("user_id", user.id)
          .eq("code_hash", hash(user.id, code))
          .select("code_hash"),
      );
      if (!used?.length) throw new ApiFailure("That recovery code isn't right, or was already used.", 400);

      const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: user.id });
      if (error) throw error;
      for (const factor of data.factors) {
        const removed = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: user.id });
        if (removed.error) throw removed.error;
      }
      unwrap(await admin.from("mfa_recovery_codes").delete().eq("user_id", user.id));

      await notify({
        userId: user.id,
        type: "security",
        title: "Two-factor sign-in was turned off",
        message: "A recovery code was used. If this wasn't you, change your password now.",
        href: "/settings#security",
      });
    },
    // Used on /two-factor, before the code is entered.
    { allowAnyAge: true, allowSingleFactor: true, allowDuringMaintenance: true },
  );
}
