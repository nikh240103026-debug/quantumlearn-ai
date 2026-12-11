import { ApiFailure, limitRate, readBody, withUser } from "@/lib/api-route";
import { passwordOk } from "@/lib/account/insight";
import { loadSessions, requestMeta } from "@/lib/account/load";
import { confirmPassword, hasPassword } from "@/lib/account/verify";
import { notify } from "@/lib/notifications/notify";
import { currentSessionId } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// POST { current, next, signOutOthers }: change my password (or set a first one).
export async function POST(request: Request) {
  return withUser(
    "ACCOUNT_PASSWORD",
    async (context) => {
      const { admin, supabase, user } = context;
      const body = await readBody(request);
      const next = typeof body.next === "string" ? body.next : "";

      if (!passwordOk(next) || next.length > 72) {
        throw new ApiFailure("Use 8 to 72 characters with an uppercase letter, a lowercase letter and a number.", 400);
      }
      if (hasPassword(user) && body.current === next) {
        throw new ApiFailure("Your new password must be different from the current one.", 400);
      }

      await limitRate(context, "password_change", 5, 3600);
      await confirmPassword(context, body.current);

      const { error } = await admin.auth.admin.updateUserById(user.id, {
        password: next,
        app_metadata: { ...user.app_metadata, has_password: true },
      });
      if (error) {
        // Supabase explains weak or leaked passwords in words meant for people.
        const weak = error.status === 422 || /weak|pwned|leaked|password/i.test(error.message);
        if (!weak) console.error("[ACCOUNT_PASSWORD]", error);
        throw new ApiFailure(weak ? error.message : "Unable to change your password. Please try again.", weak ? 400 : 500);
      }

      let signedOut = 0;
      if (body.signOutOthers === true) {
        const current = await currentSessionId(supabase);
        if (current) {
          const result = await admin.rpc("account_revoke_other_sessions", { p_user_id: user.id, p_keep: current });
          if (result.error) console.error("[ACCOUNT_PASSWORD] sign out others:", result.error.message);
          else {
            signedOut = Number(result.data ?? 0);
            if (signedOut > 0) await admin.from("push_tokens").delete().eq("user_id", user.id);
          }
        }
      }

      const { ip, userAgent } = requestMeta(request);
      const logged = await supabase.from("security_events").insert({
        user_id: user.id,
        event_type: "password_changed",
        ip_address: ip,
        user_agent: userAgent,
        metadata: { signed_out_devices: signedOut },
      });
      if (logged.error) console.error("[ACCOUNT_PASSWORD] log:", logged.error.message);

      await notify({
        userId: user.id,
        type: "security",
        title: "Your password was changed",
        message: "If this wasn't you, reset your password immediately and sign out of all devices.",
        href: "/settings#security",
      });

      return { signedOut, sessions: await loadSessions(context) };
    },
    // Account security works during maintenance too.
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}
