import "server-only";

import { emailEnabled, escapeHtml, sendEmail } from "@/lib/email";
import { EXPO_TOKEN } from "@/lib/push";
import { site } from "@/lib/site";
import type { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { fetchAllPages } from "@/lib/supabase-batch";

/*
 * Direct messages from an admin to learners: an email, a notification in
 * their QuantumLearn bell (website + app), and/or a push to their phone.
 *
 * Recipients are one or more chosen accounts, everyone with a role, or
 * the members of a college. Every send is logged in admin_messages (with
 * per-channel counts) so admins can see what each person was sent.
 *
 * Rules:
 *   - Messages to chosen accounts are service messages: they are
 *     delivered even if the person switched announcements off.
 *   - Messages to a whole role or college respect the person's
 *     "platform announcements" (bell/push) and "email updates" (email)
 *     switches in Settings > Notifications.
 *   - Email needs BREVO_API_KEY + EMAIL_FROM; one message emails at most
 *     EMAIL_CAP people (provider sending limits).
 */

type Db = ReturnType<typeof createSupabaseAdminClient>;

export const MESSAGE_CHANNELS = ["in_app", "push", "email"] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];

export const MESSAGE_AUDIENCES = ["users", "all", "students", "tutors", "admins", "organization"] as const;
export type MessageAudience = (typeof MESSAGE_AUDIENCES)[number];

export const MAX_DIRECT_RECIPIENTS = 500;
export const EMAIL_CAP = 1000;

const ROLE: Record<"students" | "tutors" | "admins", string> = { students: "student", tutors: "tutor", admins: "admin" };

export type MessageInput = {
  audience: MessageAudience;
  recipientIds: string[];
  organizationId: string | null;
  channels: MessageChannel[];
  subject: string;
  body: string;
  link: string | null;
};

export type Recipient = { id: string; name: string | null };

export class MessageProblem extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/* ------------------------------------------------------------ recipients */

export async function resolveRecipients(db: Db, input: Pick<MessageInput, "audience" | "recipientIds" | "organizationId">): Promise<Recipient[]> {
  const toRecipient = (p: { id: string; full_name: string | null; username: string | null }) => ({
    id: p.id,
    name: p.full_name || p.username || null,
  });

  if (input.audience === "users") {
    const ids = [...new Set(input.recipientIds)];
    if (!ids.length) throw new MessageProblem("Pick at least one person.");
    if (ids.length > MAX_DIRECT_RECIPIENTS) throw new MessageProblem(`Pick at most ${MAX_DIRECT_RECIPIENTS} people, or send to a group instead.`);
    const { data, error } = await db.from("profiles").select("id, full_name, username").in("id", ids);
    if (error) throw error;
    if (!data?.length) throw new MessageProblem("None of these accounts exist any more.", 404);
    return data.map(toRecipient);
  }

  if (input.audience === "organization") {
    if (!input.organizationId) throw new MessageProblem("Pick a college.");
    const { data: members, error } = await fetchAllPages<{ user_id: string }>((from, to) =>
      db.from("organization_members").select("user_id").eq("organization_id", input.organizationId!).order("user_id").range(from, to),
    );
    if (error) throw error;
    const ids = [...new Set(members.map((m) => m.user_id))];
    if (!ids.length) return [];
    const out: Recipient[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const { data, error: profileError } = await db.from("profiles").select("id, full_name, username").in("id", ids.slice(i, i + 500));
      if (profileError) throw profileError;
      out.push(...(data ?? []).map(toRecipient));
    }
    return out;
  }

  const role = input.audience === "all" ? null : ROLE[input.audience];
  const { data, error } = await fetchAllPages<{ id: string; full_name: string | null; username: string | null }>((from, to) => {
    let query = db.from("profiles").select("id, full_name, username").order("id");
    if (role) query = query.eq("role", role);
    return query.range(from, to);
  }, 200_000);
  if (error) throw error;
  return data.map(toRecipient);
}

/** People in a group broadcast who switched a kind of message off. */
async function optedOut(db: Db, key: "platform_announcements" | "email_updates"): Promise<Set<string>> {
  const { data } = await fetchAllPages<{ user_id: string; notification_preferences: Record<string, unknown> | null }>((from, to) =>
    db.from("account_settings").select("user_id, notification_preferences").order("user_id").range(from, to),
  );
  return new Set(data.filter((row) => row.notification_preferences?.[key] === false).map((row) => String(row.user_id)));
}

/* --------------------------------------------------------------- channels */

async function deliverInApp(db: Db, ids: string[], input: MessageInput): Promise<number> {
  const message = input.body.length > 1000 ? `${input.body.slice(0, 997)}…` : input.body;
  let created = 0;
  for (let i = 0; i < ids.length; i += 500) {
    const rows = ids.slice(i, i + 500).map((userId) => ({
      user_id: userId,
      title: input.subject.slice(0, 140),
      message,
      type: "system",
      href: input.link,
      is_read: false,
      read_at: null,
    }));
    const { error } = await db.from("dashboard_notifications").insert(rows);
    if (error) throw error;
    created += rows.length;
  }
  return created;
}

async function deliverPush(db: Db, ids: string[], input: MessageInput): Promise<number> {
  const tokens: string[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await db.from("push_tokens").select("token").in("user_id", ids.slice(i, i + 500));
    if (error) return 0; // push migration not run: nothing to send to
    tokens.push(...(data ?? []).map((row) => row.token).filter((t) => EXPO_TOKEN.test(t)));
  }
  let accepted = 0;
  const gone: string[] = [];
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i, i + 100);
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(
          batch.map((to) => ({
            to,
            title: input.subject.slice(0, 100),
            body: input.body.slice(0, 300),
            channelId: "reminders",
            ...(input.link && { data: { url: input.link } }),
          })),
        ),
      });
      if (!response.ok) continue;
      const tickets = ((await response.json()) as { data?: { status: string; details?: { error?: string } }[] }).data ?? [];
      tickets.forEach((ticket, index) => {
        if (ticket.status === "ok") accepted += 1;
        else if (ticket.details?.error === "DeviceNotRegistered") gone.push(batch[index]);
      });
    } catch (failure) {
      console.error("[ADMIN_MESSAGE_PUSH]", failure instanceof Error ? failure.message : failure);
    }
  }
  if (gone.length) await db.from("push_tokens").delete().in("token", gone);
  return accepted;
}

/** Email addresses of the given accounts (auth.users holds them). */
async function emailsFor(db: Db, ids: string[]): Promise<Map<string, string>> {
  const wanted = new Set(ids);
  const map = new Map<string, string>();
  if (ids.length <= 25) {
    await Promise.all(
      ids.map(async (id) => {
        const { data } = await db.auth.admin.getUserById(id);
        if (data.user?.email) map.set(id, data.user.email);
      }),
    );
    return map;
  }
  for (let page = 1; page <= 200; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    for (const u of data.users) if (wanted.has(u.id) && u.email) map.set(u.id, u.email);
    if (data.users.length < 1000 || map.size === wanted.size) break;
  }
  return map;
}

export function messageEmailHtml(input: { subject: string; body: string; link: string | null; name: string | null }): string {
  const paragraphs = escapeHtml(input.body)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px;line-height:1.6">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
  const greeting = input.name ? `<p style="margin:0 0 14px">Hi ${escapeHtml(input.name.split(" ")[0])},</p>` : "";
  const button = input.link
    ? `<p style="margin:22px 0"><a href="${escapeHtml(input.link)}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600;display:inline-block">Open in QuantumLearn</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0b1220">
<div style="max-width:560px;margin:0 auto;padding:28px 18px">
<p style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#2563eb;font-weight:700;margin:0 0 18px">${escapeHtml(site.name)}</p>
<div style="background:#ffffff;border-radius:16px;padding:26px 24px">
<h1 style="font-size:20px;line-height:1.35;margin:0 0 16px">${escapeHtml(input.subject)}</h1>
${greeting}${paragraphs}${button}
</div>
<p style="font-size:12px;color:#848d9c;line-height:1.5;margin:18px 4px 0">You're getting this because you have a ${escapeHtml(site.shortName)} account. Questions? Reply to this email or write to ${escapeHtml(site.supportEmail)}.</p>
</div></body></html>`;
}

async function deliverEmail(db: Db, recipients: Recipient[], input: MessageInput): Promise<{ sent: number; failed: number; skipped: number }> {
  const capped = recipients.slice(0, EMAIL_CAP);
  const emails = await emailsFor(db, capped.map((r) => r.id));
  const queue = capped.filter((r) => emails.has(r.id));
  let sent = 0;
  let failed = 0;
  // A few at a time: fast enough, and gentle on the provider's rate limit.
  for (let i = 0; i < queue.length; i += 5) {
    const results = await Promise.all(
      queue.slice(i, i + 5).map((r) =>
        sendEmail({
          to: emails.get(r.id)!,
          ...(r.name && { name: r.name }),
          subject: input.subject,
          html: messageEmailHtml({ ...input, name: r.name }),
          replyTo: site.supportEmail,
        }),
      ),
    );
    for (const ok of results) {
      if (ok) sent += 1;
      else failed += 1;
    }
  }
  return { sent, failed, skipped: recipients.length - queue.length };
}

/* ------------------------------------------------------------------ send */

export type SendResult = {
  id: string | null;
  status: "sent" | "partial" | "failed";
  recipients: number;
  inApp: number;
  push: number;
  email: number;
  emailFailed: number;
  emailSkipped: number;
  notes: string[];
};

export async function sendAdminMessage(db: Db, adminId: string, input: MessageInput): Promise<SendResult> {
  if (input.channels.includes("email") && !emailEnabled()) {
    throw new MessageProblem("Email isn't set up on the server yet (BREVO_API_KEY and EMAIL_FROM). Send it as a notification instead.", 409);
  }

  const everyone = await resolveRecipients(db, input);
  if (!everyone.length) throw new MessageProblem("Nobody is in this group yet.", 409);
  const isGroup = input.audience !== "users";

  const { data: log, error: logError } = await db
    .from("admin_messages")
    .insert({
      created_by: adminId,
      audience: input.audience,
      recipient_ids: input.audience === "users" ? everyone.map((r) => r.id) : [],
      organization_id: input.audience === "organization" ? input.organizationId : null,
      channels: input.channels,
      subject: input.subject,
      body: input.body,
      link: input.link,
      status: "sending",
      recipient_total: everyone.length,
    })
    .select("id")
    .single();
  if (logError) {
    const code = (logError as { code?: string }).code;
    if (code === "42P01" || code === "PGRST205") {
      throw new MessageProblem("Messaging isn't set up yet. Run the admin app migration (20261210000000) in Supabase.", 503);
    }
    throw logError;
  }

  const notes: string[] = [];
  let inApp = 0;
  let push = 0;
  let email = { sent: 0, failed: 0, skipped: 0 };
  let failure: string | null = null;

  try {
    const bellOff = isGroup && (input.channels.includes("in_app") || input.channels.includes("push")) ? await optedOut(db, "platform_announcements") : new Set<string>();
    const bellIds = everyone.map((r) => r.id).filter((id) => !bellOff.has(id));
    if (bellOff.size && isGroup) notes.push(`${everyone.length - bellIds.length} people turned announcements off and were skipped for the bell and push.`);

    if (input.channels.includes("in_app")) inApp = await deliverInApp(db, bellIds, input);
    if (input.channels.includes("push")) push = await deliverPush(db, bellIds, input);
    if (input.channels.includes("email")) {
      const emailOff = isGroup ? await optedOut(db, "email_updates") : new Set<string>();
      const emailRecipients = everyone.filter((r) => !emailOff.has(r.id));
      if (emailOff.size) notes.push(`${everyone.length - emailRecipients.length} people turned email updates off.`);
      if (emailRecipients.length > EMAIL_CAP) notes.push(`Email goes to the first ${EMAIL_CAP} people only (sending limit).`);
      email = await deliverEmail(db, emailRecipients, input);
    }
    if (input.channels.includes("push") && push === 0) notes.push("No phone had push notifications turned on.");
  } catch (error) {
    console.error("[ADMIN_MESSAGE]", error);
    failure = "Delivery stopped part-way. Check the counts before sending again.";
  }

  const delivered = inApp + push + email.sent;
  const status: SendResult["status"] = failure ? (delivered ? "partial" : "failed") : email.failed ? "partial" : "sent";

  await db
    .from("admin_messages")
    .update({
      status,
      in_app_count: inApp,
      push_count: push,
      email_count: email.sent,
      email_failed: email.failed,
      error_message: failure,
      completed_at: new Date().toISOString(),
    })
    .eq("id", log.id);

  if (failure) notes.unshift(failure);
  return {
    id: log.id,
    status,
    recipients: everyone.length,
    inApp,
    push,
    email: email.sent,
    emailFailed: email.failed,
    emailSkipped: email.skipped,
    notes,
  };
}
