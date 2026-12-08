import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { card, PlainPage } from "@/components/ui/Plain";
import { AGE_MESSAGE } from "@/lib/age";
import { getAgeStatus } from "@/lib/age-gate";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { afterSignInPath, safeReturnPath } from "@/lib/return-to";

import { AgeForm } from "./AgeForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your age", robots: { index: false } };

export default async function AgeCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  // The page they were going to before signing in, if any.
  const next = safeReturnPath((await searchParams).next);

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const status = await getAgeStatus(user.id);
  if (status === "ok") redirect(afterSignInPath(next));

  return (
    <PlainPage title="Your age">
      {status === "unknown" ? (
        <AgeForm next={next} />
      ) : (
        <p className={`${card} text-sm leading-6`}>
          {AGE_MESSAGE} You can <Link href="/settings" className="text-blue-300">download your data or delete your account</Link>.
          If your age is wrong, <Link href="/support" className="text-blue-300">contact support</Link>.
        </p>
      )}
    </PlainPage>
  );
}
