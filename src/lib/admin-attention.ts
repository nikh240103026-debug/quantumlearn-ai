import "server-only";

import type { Attention } from "@/components/admin/AdminShell";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/*
 * Counts of work waiting for an admin: the sidebar badges on the web and
 * the inbox counters in the admin app. Each count is independent: one
 * failing query hides its badge only.
 */
export async function loadAttention(): Promise<Attention> {
  const db = createSupabaseAdminClient();
  const head = { count: "exact" as const, head: true };
  const queries = {
    roleRequests: db.from("role_requests").select("id", head).eq("status", "pending"),
    feedback: db.from("feedback").select("id", head).eq("status", "open"),
    support: db.from("support_tickets").select("id", head).eq("status", "open"),
    reports: db.from("reports").select("id", head).eq("status", "open"),
    communityReports: db.from("community_reports").select("id", head).eq("status", "pending"),
    questionReports: db.from("practice_question_reports").select("id", head).eq("status", "open"),
    errors: db.from("app_errors").select("id", head).is("resolved_at", null),
    commentReports: db.from("masterclass_comment_reports").select("comment_id", head),
  };
  const entries = await Promise.all(
    Object.entries(queries).map(async ([key, query]) => {
      const { count, error } = await query;
      return [key, error ? 0 : count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/*
 * The web admin console isn't launched yet: admins use the QuantumLearn
 * Admin app, which calls /api/admin/* (those stay on). In production the
 * /admin pages answer 404 unless ADMIN_WEB_ENABLED=true; in development
 * they are always on.
 */
export function adminWebEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ADMIN_WEB_ENABLED === "true";
}
