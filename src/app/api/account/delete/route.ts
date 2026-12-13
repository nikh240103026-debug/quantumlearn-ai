import { ApiFailure, limitRate, readBody, withUser } from "@/lib/api-route";
import { confirmPassword } from "@/lib/account/verify";

export const dynamic = "force-dynamic";

const PHRASE = "DELETE MY ACCOUNT";

// DELETE { confirmation, password }: close my account for good.
export async function DELETE(request: Request) {
  return withUser(
    "ACCOUNT_DELETE",
    async (context) => {
      const { admin, user } = context;
      const body = await readBody(request).catch(() => ({}) as Record<string, unknown>);

      // Checked first, so typos don't use up the daily attempts.
      if (body.confirmation !== PHRASE) throw new ApiFailure(`Please type ${PHRASE} to confirm.`, 400);

      // Three a day, and fail closed if the limit can't be checked.
      try {
        await limitRate(context, "account_delete", 3, 86400);
      } catch (error) {
        if (error instanceof ApiFailure) throw new ApiFailure("Too many deletion attempts. Please try again tomorrow.", 429);
        console.error("[ACCOUNT_DELETE] rate limit check failed", error);
        throw new ApiFailure("Unable to process the request right now. Please try again later.", 503);
      }

      // An unattended browser must not be enough to erase an account.
      await confirmPassword(context, body.password);

      // Kept for 180 days (see the Privacy Policy). Saved first, because the
      // account is gone afterwards.
      const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      const record = await admin.from("closed_accounts").upsert({
        user_id: user.id,
        email: user.email,
        full_name: profile?.full_name ?? null,
        registered_at: user.created_at,
      });
      if (record.error) console.error("[ACCOUNT_DELETE] record:", record.error);

      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) {
        await admin.from("closed_accounts").delete().eq("user_id", user.id);
        console.error("[ACCOUNT_DELETE]", error);
        throw new ApiFailure("Unable to delete your account. Please try again or contact support.", 500);
      }
    },
    // Leaving must always be possible: under-age accounts and maintenance included.
    { allowAnyAge: true, allowDuringMaintenance: true },
  );
}
