import "server-only";

import { after } from "next/server";
import type { User } from "@supabase/supabase-js";

import { alertAdmins } from "@/lib/admin-alerts";
import { cleanDesignation, OTHER } from "@/lib/designations";
import { personLabel, requestRole } from "@/lib/role-requests";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isMissingTableError } from "@/lib/supabase-errors";

const DAYS = 14 * 24 * 3600 * 1000;
const seen = new Set<string>();

/**
 * Tells the admins once about a new account, the first time it signs in on
 * the website or in the app (so only after the email is confirmed), and sends
 * the role request chosen at sign-up. Runs after the response.
 */
export function noticeNewAccount(user: User) {
  if (seen.has(user.id) || Date.now() - Date.parse(user.created_at) > DAYS) return;
  if (seen.size > 5000) seen.clear();
  seen.add(user.id);
  after(() => announce(user).catch((failure) => console.error("[NEW_ACCOUNT]", failure)));
}

async function announce(user: User) {
  const db = createSupabaseAdminClient();
  const { error } = await db.from("signup_alerts").insert({ user_id: user.id });
  if (error) {
    // Already announced, or the migration hasn't been run.
    if (error.code === "23505" || isMissingTableError(error)) return;
    seen.delete(user.id);
    throw error;
  }

  const meta = user.user_metadata ?? {};
  const institute = typeof meta.institute === "string" ? meta.institute.trim().slice(0, 160) : "";
  const provider = user.app_metadata?.provider;
  await alertAdmins("signups", {
    title: "New person joined",
    body: `${personLabel(user)}${institute ? `, ${institute}` : ""}${provider && provider !== "email" ? `, signed up with ${provider}` : ""}`,
    url: `/users/${user.id}`,
  });

  // Chosen by the person at sign-up, so checked like any other input.
  const designation = cleanDesignation(OTHER, meta.requested_designation);
  if (designation && designation !== "Student") await requestRole(db, user, designation, institute || null);
}
