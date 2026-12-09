import type { Metadata } from "next";
import { notFound } from "next/navigation";

import AdminShell, { type Attention } from "@/components/admin/AdminShell";
import { requireAdmin } from "@/lib/admin";
import { adminWebEnabled, loadAttention } from "@/lib/admin-attention";
import { getPlatformSettings } from "@/lib/platform-settings";

export const metadata: Metadata = {
  title: { default: "Admin console", template: "%s · Admin · QuantumLearn" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Admins work from the admin app until the web console launches.
  if (!adminWebEnabled()) notFound();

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
