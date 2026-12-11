import { ApiFailure, idField, limitRate, readBody, unwrap, withUser } from "@/lib/api-route";
import { loadSessions, recordActivity } from "@/lib/account/load";
import { describeDevice } from "@/lib/account/insight";
import { notify } from "@/lib/notifications/notify";
import { currentSessionId } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

const UNAVAILABLE = "The device list isn't available right now. You can still sign out everywhere.";

// GET: the devices my account is signed in on.
export async function GET() {
  return withUser(
    "ACCOUNT_SESSIONS",
    async (context) => ({ sessions: await loadSessions(context) }),
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}

// DELETE { id }: sign one device out. DELETE { others: true }: every device but this one.
export async function DELETE(request: Request) {
  return withUser(
    "ACCOUNT_SESSIONS",
    async (context) => {
      const { admin, supabase, user } = context;
      const body = await readBody(request);
      await limitRate(context, "session_revoke", 30, 3600);

      const current = await currentSessionId(supabase);
      if (!current) throw new ApiFailure("We couldn't tell which device this is. Sign in again and retry.", 409);

      if (body.others === true) {
        const { data, error } = await admin.rpc("account_revoke_other_sessions", { p_user_id: user.id, p_keep: current });
        if (error) throw new ApiFailure(UNAVAILABLE, 503);
        const count = Number(data ?? 0);
        if (count > 0) {
          // The phone app's sessions are gone too, so stop sending it notifications.
          unwrap(await admin.from("push_tokens").delete().eq("user_id", user.id));
          await recordActivity(context, request, "other_sessions_revoked", { devices: count });
        }
        return { signedOut: count, sessions: await loadSessions(context) };
      }

      const id = idField(body.id);
      if (id === current) throw new ApiFailure("To sign out of this device, use Sign out in the menu.", 400);

      const before = await loadSessions(context);
      const target = before?.find((session) => session.id === id);
      const { data, error } = await admin.rpc("account_revoke_session", { p_user_id: user.id, p_session_id: id });
      if (error) throw new ApiFailure(UNAVAILABLE, 503);
      if (!data) throw new ApiFailure("That device is already signed out.", 404);

      const device = describeDevice(target?.userAgent).label;
      await recordActivity(context, request, "session_revoked", { device });
      await notify({
        userId: user.id,
        type: "security",
        title: "A device was signed out",
        message: `${device} was signed out of your account. If this wasn't you, change your password.`,
        href: "/settings#security",
      });
      return { signedOut: 1, sessions: await loadSessions(context) };
    },
    // Account security works during maintenance too.
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}
