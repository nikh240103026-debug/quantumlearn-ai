import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountCenter } from "@/components/account/AccountCenter";
import { loadAccount } from "@/lib/account/load";
import { signInPath } from "@/lib/return-to";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Your account",
  description: "Manage your profile, sign-in and security, devices, notifications, plan and data.",
  robots: { index: false },
};

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect(signInPath("/settings"));

  const account = await loadAccount({ user, supabase, admin: createSupabaseAdminClient() });

  return <AccountCenter initial={account} />;
}
