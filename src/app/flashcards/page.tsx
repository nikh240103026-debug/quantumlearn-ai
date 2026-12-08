import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PlainPage } from "@/components/ui/Plain";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import { FlashcardsClient } from "./FlashcardsClient";
import { signInPath } from "@/lib/return-to";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Flashcards", robots: { index: false } };

export default async function FlashcardsPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(signInPath("/flashcards"));

  return (
    <PlainPage title="Flashcards" intro="Cards you remember come back less often. Cards you forget come back soon.">
      <FlashcardsClient />
    </PlainPage>
  );
}
