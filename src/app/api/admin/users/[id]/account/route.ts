import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

/*
 * POST /api/admin/users/[id]/account  { action, reason? }
 *
 * Support tools for one account:
 *   password_reset       Supabase emails them a password-reset link
 *   resend_confirmation  sends the sign-up confirmation email again
 *   confirm_email        marks the email as confirmed (checked by hand)
 *   reset_two_factor     removes their two-factor apps and signs them out,
 *                        for someone who lost their phone and codes
 * Every action is written to the audit log.
 */

const ACTIONS = ["password_reset", "resend_confirmation", "confirm_email", "reset_two_factor"] as const;
type Action = (typeof ACTIONS)[number];

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAdmin("ADMIN_USER_ACCOUNT", async ({ supabase, adminSupabase, admin }) => {
    const { id } = await params;
    if (!UUID.test(id)) throw new ApiFailure("Pick a valid user.", 400);
    const body = await readBody(request);
    const action = body.action as Action;
    if (!ACTIONS.includes(action)) throw new ApiFailure("Unknown action.", 400);
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";

    const { data: found, error: findError } = await adminSupabase.auth.admin.getUserById(id);
    if (findError || !found.user) throw new ApiFailure("User not found.", 404);
    const user = found.user;
    const email = user.email ?? "";
    const confirmed = Boolean(user.email_confirmed_at ?? user.confirmed_at);

    let result: Record<string, unknown> = {};

    if (action === "password_reset") {
      if (!email) throw new ApiFailure("This account has no email address.", 409);
      const { error } = await adminSupabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${site.url}/auth/callback?type=recovery`,
      });
      if (error) throw new ApiFailure(`Couldn't send the reset email: ${error.message}`, 502);
      result = { message: `Password reset email sent to ${email}.` };
    } else if (action === "resend_confirmation") {
      if (!email) throw new ApiFailure("This account has no email address.", 409);
      if (confirmed) throw new ApiFailure("This email is already confirmed.", 409);
      const { error } = await adminSupabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${site.url}/auth/callback?next=/dashboard` },
      });
      if (error) throw new ApiFailure(`Couldn't send the email: ${error.message}`, 502);
      result = { message: `Confirmation email sent to ${email}.` };
    } else if (action === "confirm_email") {
      if (confirmed) throw new ApiFailure("This email is already confirmed.", 409);
      const { error } = await adminSupabase.auth.admin.updateUserById(id, { email_confirm: true });
      if (error) throw new Error(`updateUserById failed: ${error.message}`);
      result = { message: "Email marked as confirmed." };
    } else {
      if (id === admin.id) throw new ApiFailure("You can't reset your own two-factor sign-in here.", 400);
      if (!reason) throw new ApiFailure("Please give a reason.", 400);
      const { data: factors, error: listError } = await adminSupabase.auth.admin.mfa.listFactors({ userId: id });
      if (listError) throw new Error(`listFactors failed: ${listError.message}`);
      const all = factors?.factors ?? [];
      if (!all.length) throw new ApiFailure("This account has no two-factor apps.", 409);
      for (const factor of all) {
        const { error } = await adminSupabase.auth.admin.mfa.deleteFactor({ userId: id, id: factor.id });
        if (error) throw new Error(`deleteFactor failed: ${error.message}`);
      }
      // Recovery codes belong to the removed setup; a missing table is fine.
      await adminSupabase.from("mfa_recovery_codes").delete().eq("user_id", id);
      const { error: revokeError } = await adminSupabase.rpc("revoke_user_sessions", { p_user_id: id });
      result = {
        message: "Two-factor sign-in removed. They can sign in with their password and set it up again.",
        ...(revokeError && { warning: "Their open sessions couldn't be ended." }),
      };
    }

    await writeAdminAuditLog({
      supabase,
      action: `user.${action}`,
      resourceType: "user",
      resourceId: id,
      metadata: { changedBy: admin.id, ...(reason && { reason }) },
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      userAgent: request.headers.get("user-agent"),
    });

    return { ok: true, ...result };
  });
}
