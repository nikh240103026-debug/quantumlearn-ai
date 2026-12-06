import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { emailEnabled, escapeHtml, sendEmail } from "@/lib/email";
import { sendPush } from "@/lib/push";
import { site } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

const BATCH = 40;

function signature(userId: string): string {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")
    .update(`unsubscribe:${userId}`)
    .digest("base64url");
}

export function unsubscribePath(userId: string): string {
  return `/unsubscribe?u=${userId}&s=${signature(userId)}`;
}

export function validUnsubscribe(userId: string, given: string): boolean {
  const [a, b] = [Buffer.from(signature(userId)), Buffer.from(given)];
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function turnOffReminders(userId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("account_settings")
    .select("notification_preferences")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  const saved = await admin.from("account_settings").upsert({
    user_id: userId,
    notification_preferences: { ...(data?.notification_preferences ?? {}), study_reminders: false },
    updated_at: new Date().toISOString(),
  });
  if (saved.error) throw saved.error;
}

export async function sendReminders(): Promise<{ candidates: number; sent: number }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("reminder_candidates", { p_limit: BATCH });
  if (error) throw error;

  const learners = (data ?? []) as { user_id: string; email: string; full_name: string | null }[];
  let sent = 0;

  for (const learner of learners) {
    const name = learner.full_name?.split(" ")[0];
    const pushed = await sendPush(learner.user_id, {
      title: "Ready for a short lesson?",
      body: "Pick up where you left off. Ten minutes is enough.",
      url: "/dashboard",
    });

    // A phone notification is enough; otherwise email.
    let delivered = pushed > 0;
    if (!delivered && emailEnabled()) {
      const unsubscribe = `${site.url}${unsubscribePath(learner.user_id)}`;
      delivered = await sendEmail({
        to: learner.email,
        subject: "Pick up where you left off",
        html: `<p>Hi ${escapeHtml(name ?? "there")},</p><p>Your next quantum computing lesson is waiting. Ten minutes is enough to keep going.</p><p><a href="${site.url}/dashboard">Continue learning</a></p><p style="color:#666;font-size:12px">You asked ${site.name} for study reminders. <a href="${unsubscribe}">Stop these emails</a></p>`,
        headers: { "List-Unsubscribe": `<${unsubscribe}>` },
      });
    }

    if (delivered) {
      sent++;
      const logged = await admin.rpc("log_reminder", { p_user_id: learner.user_id });
      // Without the log, tomorrow's run would send again.
      if (logged.error) throw logged.error;
    }
  }

  return { candidates: learners.length, sent };
}
