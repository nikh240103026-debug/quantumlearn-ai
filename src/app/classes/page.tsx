import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PlainPage } from "@/components/ui/Plain";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import { ClassesClient } from "./ClassesClient";
import { signInPath } from "@/lib/return-to";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Classes", robots: { index: false } };

export default async function ClassesPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(signInPath("/classes"));

  return (
    <PlainPage title="Classes" intro="Join your teacher's class with a code and see what's assigned.">
      <ClassesClient />
    </PlainPage>
  );
}
