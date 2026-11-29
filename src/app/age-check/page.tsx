import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { card, PlainPage } from "@/components/ui/Plain";
import { AGE_MESSAGE } from "@/lib/age";
import { getAgeStatus } from "@/lib/age-gate";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import { AgeForm } from "./AgeForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your age", robots: { index: false } };

export default async function AgeCheckPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const status = await getAgeStatus(user.id);
  if (status === "ok") redirect("/dashboard");

  return (
    <PlainPage title="Your age">
      {status === "unknown" ? (
        <AgeForm />
      ) : (
        <p className={`${card} text-sm leading-6`}>
          {AGE_MESSAGE} You can <Link href="/settings" className="text-blue-300">download your data or delete your account</Link>.
          If your age is wrong, <Link href="/support" className="text-blue-300">contact support</Link>.
        </p>
      )}
    </PlainPage>
  );
}
