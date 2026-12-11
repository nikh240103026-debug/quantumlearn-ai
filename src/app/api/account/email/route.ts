import { ApiFailure, limitRate, readBody, withUser } from "@/lib/api-route";
import { requestMeta } from "@/lib/account/load";
import { confirmPassword } from "@/lib/account/verify";
import { notify } from "@/lib/notifications/notify";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// POST { current, email }: ask to move my account to a new address.
// Nothing changes until the link sent to the new address is opened.
export async function POST(request: Request) {
  return withUser(
    "ACCOUNT_EMAIL",
    async (context) => {
      const { supabase, user } = context;
      const body = await readBody(request);
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

      if (!EMAIL.test(email) || email.length > 254) throw new ApiFailure("Enter a valid email address.", 400);
      if (email === user.email?.toLowerCase()) throw new ApiFailure("That's already your email address.", 400);

      await limitRate(context, "email_change", 5, 3600);
      await confirmPassword(context, body.current);

      const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${new URL(request.url).origin}/auth/callback?next=${encodeURIComponent("/settings")}` });
      if (error) {
        if (error.status === 429) throw new ApiFailure("Too many emails sent. Please wait a few minutes and try again.", 429);
        if (error.status === 422 || /registered|exists|already/i.test(error.message)) {
          throw new ApiFailure("That address can't be used. It may belong to another account.", 409);
        }
        console.error("[ACCOUNT_EMAIL]", error);
        throw new ApiFailure("Unable to start the email change. Please try again.", 500);
      }

      const { ip, userAgent } = requestMeta(request);
      const logged = await supabase.from("security_events").insert({
        user_id: user.id,
        event_type: "email_change_requested",
        ip_address: ip,
        user_agent: userAgent,
        // Enough to recognise the address, without storing it twice.
        metadata: { email: email.replace(/^(.).*(@.*)$/, "$1***$2") },
      });
      if (logged.error) console.error("[ACCOUNT_EMAIL] log:", logged.error.message);

      await notify({
        userId: user.id,
        type: "security",
        title: "Email change requested",
        message: "If this wasn't you, change your password immediately and sign out of all devices.",
        href: "/settings#security",
      });

      return { pendingEmail: email };
    },
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}
