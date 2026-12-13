import "server-only";

import { site } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/*
 * Tells a learner when the legal documents changed, and reminds them of the
 * rules every 90 days. Required by law, so notification settings don't apply.
 * Never throws.
 */
export async function sendPolicyNotice(userId: string): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const { data: kind, error } = await admin.rpc("take_policy_notice", { p_user_id: userId, p_version: site.policiesUpdated });
    if (error) {
      // PGRST202: the migration hasn't been run.
      if (error.code !== "PGRST202") console.error("[POLICY_NOTICE]", error);
      return;
    }
    if (kind !== "updated" && kind !== "rules") return;

    const { error: failed } = await admin.from("dashboard_notifications").insert({
      user_id: userId,
      type: "system",
      is_read: false,
      ...(kind === "updated"
        ? { title: "Our terms and privacy policy changed", message: "The platform is for people aged 18 and over. Please read the new Terms and Privacy Policy.", href: "/terms" }
        : { title: "A reminder of the rules", message: "Breaking the Terms, Privacy Policy or Community Guidelines can lead to removed content, a suspended or closed account, and legal penalties.", href: "/terms" }),
    });
    if (failed) console.error("[POLICY_NOTICE]", failed);
  } catch (error) {
    console.error("[POLICY_NOTICE]", error);
  }
}
