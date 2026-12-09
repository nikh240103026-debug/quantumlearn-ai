import { NextResponse } from "next/server";

import { ageProblem } from "@/lib/age";
import { DAILY_MINUTES, GOALS, LEVELS, ONBOARDING_FLAG } from "@/lib/onboarding";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { maintenancePause } from "@/lib/maintenance";

/*
 * POST /api/onboarding
 *   { skip: true }  or  { level, goal, minutes, age? }
 */
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

  const paused = await maintenancePause(user.id);
  if (paused) return paused;

  let body: Record<string, unknown> | null = null;
  try {
    body = await request.json();
  } catch {
    // Rejected below.
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Google accounts arrive without an age.
  const { data: current, error: currentError } = await supabase
    .from("profiles")
    .select("age")
    .eq("id", user.id)
    .maybeSingle();

  if (currentError) {
    console.error("[ONBOARDING]", currentError);
    return NextResponse.json({ error: "Unable to save your answers." }, { status: 500 });
  }

  const ageKnown = current?.age != null;

  if (body.skip === true && !ageKnown) {
    return NextResponse.json({ error: "Please enter your age first." }, { status: 400 });
  }

  if (body.skip !== true) {
    const { level, goal, minutes, age } = body;

    if (
      !LEVELS.some((item) => item.value === level) ||
      !GOALS.some((item) => item === goal) ||
      !DAILY_MINUTES.some((item) => item === minutes)
    ) {
      return NextResponse.json({ error: "Please answer every question." }, { status: 400 });
    }

    const hasAge = !ageKnown;
    if (hasAge) {
      const problem = ageProblem(typeof age === "number" ? age : NaN);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }

    const { data: settings, error: settingsError } = await supabase
      .from("account_settings")
      .select("learning_preferences")
      .eq("user_id", user.id)
      .maybeSingle();

    const { error: profileError } = settingsError
      ? { error: settingsError }
      : await supabase
          .from("profiles")
          .update({
            quantum_experience: level,
            learning_level: level,
            learning_goal: goal,
            ...(hasAge && { age }),
            last_profile_update_at: new Date().toISOString(),
          })
          .eq("id", user.id)
          .select("id")
          .single();

    // Merge, so other learning preferences aren't lost.
    const { error: saveError } = profileError
      ? { error: profileError }
      : await supabase.from("account_settings").upsert({
          user_id: user.id,
          learning_preferences: {
            ...(settings?.learning_preferences ?? {}),
            daily_goal_minutes: minutes,
          },
          updated_at: new Date().toISOString(),
        });

    if (saveError) {
      console.error("[ONBOARDING]", saveError);
      return NextResponse.json({ error: "Unable to save your answers." }, { status: 500 });
    }
  }

  // Merged into existing metadata. The admin API also works for mobile app
  // requests, which have a token but no stored session to update.
  const { error } = await createSupabaseAdminClient().auth.admin.updateUserById(user.id, {
    user_metadata: { [ONBOARDING_FLAG]: true },
  });

  if (error) {
    console.error("[ONBOARDING] flag:", error);
    return NextResponse.json({ error: "Unable to finish setup. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
