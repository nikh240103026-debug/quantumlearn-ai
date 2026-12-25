import "server-only";

import type { User } from "@supabase/supabase-js";

import { queueAdminAlert } from "@/lib/admin-alerts";
import { messageEmailHtml } from "@/lib/admin-messaging";
import { ROLE_NAMES } from "@/lib/designations";
import { sendEmail } from "@/lib/email";
import { notify } from "@/lib/notifications/notify";
import { site } from "@/lib/site";
import type { createSupabaseAdminClient } from "@/lib/supabase-admin";

type Db = ReturnType<typeof createSupabaseAdminClient>;

/** "Name (email)", for alerts to admins. */
export function personLabel(user: User): string {
  const name = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().slice(0, 100) : "";
  return name && user.email ? `${name} (${user.email})` : name || user.email || "Someone";
}

/** Saves the request (or changes the open one) and tells the admins. */
export async function requestRole(db: Db, user: User, designation: string, organisation: string | null) {
  const { data: profile } = await db.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  const name = profile?.full_name?.trim().slice(0, 100) || user.email?.slice(0, 100) || "Someone";
  const fields = { title: `${name} asks to be: ${designation}`, designation, organisation, updated_at: new Date().toISOString() };

  const change = () => db.from("role_requests").update(fields).eq("user_id", user.id).eq("status", "pending").select("id").maybeSingle();
  let { data, error } = await change();
  if (!error && !data) {
    ({ data, error } = await db.from("role_requests").insert({ user_id: user.id, ...fields }).select("id").single());
    // Two taps at once: the other one made it.
    if (error?.code === "23505") ({ data, error } = await change());
  }
  if (error) throw error;

  queueAdminAlert("roles", {
    title: `Role request: ${designation}`,
    body: `${personLabel(user)} asks to be: ${designation}${organisation ? `, ${organisation}` : ""}`,
    url: `/records/roleRequests/${data!.id}`,
  });
}

export const ROLE_DECISIONS: Record<string, "tutor" | "researcher" | "student" | null> = {
  approve_tutor: "tutor",
  approve_researcher: "researcher",
  approve_student: "student",
  decline: null,
};

/** An admin's answer. Returns what to store on the request, or a problem. */
export async function decideRole(
  db: Db,
  request: { user_id: string; designation: string },
  role: "tutor" | "researcher" | "student" | null,
): Promise<{ problem: string } | { status: "approved" | "declined"; granted_role: string | null; previousRole: string | null }> {
  const { data: profile, error } = await db.from("profiles").select("role").eq("id", request.user_id).maybeSingle();
  if (error) throw error;
  if (!profile) return { problem: "This account no longer exists." };
  // Never changes an administrator from here: that has its own checks in People.
  if (role && profile.role === "admin") return { problem: "This person is an administrator. Change their role from People." };

  if (role && profile.role !== role) {
    const { error: failed } = await db.from("profiles").update({ role, updated_at: new Date().toISOString() }).eq("id", request.user_id);
    if (failed) throw failed;
  }
  return { status: role ? "approved" : "declined", granted_role: role, previousRole: profile.role };
}

/** Tells the person, in the bell, on their phone and by email. */
export async function announceDecision(db: Db, request: { user_id: string; designation: string }, role: string | null) {
  const title = role ? "Your request was approved" : "About your role request";
  const message = role
    ? `You asked to be: ${request.designation}. Your account type is now ${ROLE_NAMES[role]}.${role === "tutor" ? " You can create classes now." : ""}`
    : `You asked to be: ${request.designation}. We couldn't approve it. Write to us in Support if you think this is a mistake.`;
  const href = role === "tutor" ? "/classes" : role ? "/settings#profile" : "/support";
  await notify({ userId: request.user_id, type: "system", title, message, href });
  const { data } = await db.auth.admin.getUserById(request.user_id);
  if (data.user?.email) {
    await sendEmail({
      to: data.user.email,
      subject: title,
      html: messageEmailHtml({ subject: title, body: message, link: `${site.url}${href}`, name: null }),
      replyTo: site.supportEmail,
    });
  }
}
