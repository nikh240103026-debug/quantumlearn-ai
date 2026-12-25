import { NextResponse, type NextRequest } from "next/server";

import { ageBlocks, getAgeStatus } from "@/lib/age-gate";
import { noticeNewAccount } from "@/lib/new-account";
import { needsOnboarding } from "@/lib/onboarding";
import { AFTER_SIGN_IN, safeReturnPath, signInPath } from "@/lib/return-to";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/*
 * GET /auth/continue?next=/some/page
 *
 * The last stop after signing in. Runs the same checks the dashboard
 * does (age gate, new-account welcome) and then opens the page the
 * learner was on when they chose to sign in.
 */
export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const next = safeReturnPath(searchParams.get("next")) ?? AFTER_SIGN_IN;
  const carry = `next=${encodeURIComponent(next)}`;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}${signInPath(next)}`);
  }

  noticeNewAccount(user);

  if (ageBlocks(await getAgeStatus(user.id))) {
    return NextResponse.redirect(`${origin}/age-check?${carry}`);
  }

  if (needsOnboarding(user)) {
    return NextResponse.redirect(`${origin}/welcome?${carry}`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
