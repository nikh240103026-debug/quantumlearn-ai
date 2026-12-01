import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase-server";

import { WelcomeForm } from "./WelcomeForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Welcome",
  robots: { index: false },
};

export default async function WelcomePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Pre-fill whatever the signup form already asked.
  const { data: profile } = await supabase
    .from("profiles")
    .select("age, quantum_experience")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-2xl px-4 pb-24 pt-24 sm:px-6">
        <WelcomeForm
          askAge={profile?.age == null}
          initialLevel={profile?.quantum_experience ?? ""}
        />
      </div>
    </main>
  );
}
