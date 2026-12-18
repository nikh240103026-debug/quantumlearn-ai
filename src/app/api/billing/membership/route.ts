import { NextResponse } from "next/server";

import { getMembership } from "@/lib/premium";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * GET: the signed-in learner's plan, { tier, until }, for the premium look of
 * the navigation and home page. Signed out: no plan (not an error, so pages
 * can ask without knowing who is there).
 */
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const membership = user ? await getMembership(user.id) : { tier: null, until: null };
  return NextResponse.json(membership, { headers: { "Cache-Control": "private, no-store" } });
}
