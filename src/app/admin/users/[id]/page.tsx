import { notFound } from "next/navigation";

import { requireAdmin } from "@/lib/admin";
import { loadUserDetail } from "@/lib/admin-user-detail";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { UserDetailView } from "@/components/admin/users/UserDetailView";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Service role AFTER requireAdmin(): the admin's own session can't read
  // other users' rows under RLS.
  const data = await loadUserDetail(createSupabaseAdminClient(), id, admin.id);
  if (!data) notFound();

  return <UserDetailView data={data} />;
}
