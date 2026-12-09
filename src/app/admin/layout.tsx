import type { Metadata } from "next";

import AdminShell, { type Attention } from "@/components/admin/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { getPlatformSettings } from "@/lib/platform-settings";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const metadata: Metadata = {
  title: { default: "Admin console", template: "%s · Admin · QuantumLearn" },
  robots: { index: false, follow: false },
};

/*
 * Counts of work waiting for an admin, shown as badges in the sidebar.
 * Each count is independent: one failing query hides its badge only.
 */
async function loadAttention(): Promise<Attention> {
  const db = createSupabaseAdminClient();
  const head = { count: "exact" as const, head: true };
  const queries = {
    feedback: db.from("feedback").select("id", head).eq("status", "open"),
    support: db.from("support_tickets").select("id", head).eq("status", "open"),
    reports: db.from("reports").select("id", head).eq("status", "open"),
    communityReports: db.from("community_reports").select("id", head).eq("status", "pending"),
    questionReports: db.from("practice_question_reports").select("id", head).eq("status", "open"),
    errors: db.from("app_errors").select("id", head).is("resolved_at", null),
  };
  const entries = await Promise.all(
    Object.entries(queries).map(async ([key, query]) => {
      const { count, error } = await query;
      return [key, error ? 0 : count ?? 0] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const admin = await requireAdmin();
  const [attention, settings] = await Promise.all([
    loadAttention().catch(() => ({}) as Attention),
    getPlatformSettings(),
  ]);

  return (
    <AdminShell
      admin={{ name: admin.full_name || admin.username || admin.email || "Administrator", email: admin.email }}
      attention={attention}
      maintenance={settings.maintenanceMode}
    >
      {children}
    </AdminShell>
  );
}
