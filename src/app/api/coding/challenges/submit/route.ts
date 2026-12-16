import { NextRequest, NextResponse } from "next/server";

import { runOnEngine } from "@/lib/coding-engine-server";
import { findChallenge, judgeChallenge, type ChallengeDefinition } from "@/lib/coding/challenge-grading";
import { maintenancePause } from "@/lib/maintenance";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// The sleeping engine can need two minutes to start.
export const maxDuration = 180;

const MAX_CODE_LENGTH = 50_000;

function validateCode(code: string): string | null {
  if (!code.trim()) {
    return "No code was provided.";
  }

  if (code.length > MAX_CODE_LENGTH) {
    return `Code is too large. Maximum allowed size is ${MAX_CODE_LENGTH} characters.`;
  }

  return null;
}

async function recordChallengeCompletion(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  challenge: ChallengeDefinition,
) {
  try {
    const { data: existing, error: lookupError } = await supabase
      .from("ai_activity")
      .select("id")
      .eq("user_id", userId)
      .eq("activity_type", "coding_challenge_completed")
      .eq("metadata->>challenge_id", challenge.id)
      .limit(1);

    if (lookupError) {
      console.error("Challenge completion lookup error:", lookupError);
      return;
    }

    // Points are awarded once per challenge.
    if (existing && existing.length > 0) {
      return;
    }

    const { error: insertError } = await supabase.from("ai_activity").insert({
      user_id: userId,
      activity_type: "coding_challenge_completed",
      source_page: "/coding/challenges",
      topic: challenge.topic,
      description: `Completed coding challenge "${challenge.id}".`,
      metadata: {
        challenge_id: challenge.id,
        points: challenge.points,
        difficulty: challenge.difficulty,
      },
    });

    if (insertError) {
      console.error("Challenge completion insert error:", insertError);
    }
  } catch (error) {
    // Recording progress must never break grading.
    console.error("Challenge completion recording failed:", error);
  }
}

/*
 * Answers:
 *   200 { success: true, passed, feedback, ... }    the program ran and was checked
 *   200 { success: false, passed: false, error }    the program failed or was refused
 *   503 { success: false, unavailable: true, error } nothing ran: NOT an attempt
 */
export async function POST(request: NextRequest) {
  try {
    // Anonymous requests must not be able to use the execution service.
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
    }

    const paused = await maintenancePause(user.id);
    if (paused) return paused;

    const body = await request.json().catch(() => null);

    const challenge = findChallenge(body?.challengeId);

    if (!challenge) {
      return NextResponse.json({ success: false, error: "Invalid challenge." }, { status: 400 });
    }

    const code = typeof body?.code === "string" ? body.code : "";

    const validationError = validateCode(code);

    if (validationError) {
      return NextResponse.json({ success: false, error: validationError }, { status: 400 });
    }

    const verdict = judgeChallenge(challenge, code, await runOnEngine(code));
    const base = { challengeId: challenge.id, maxPoints: challenge.points };

    if (verdict.kind === "unavailable") {
      // No points change and nothing is recorded: the answer was never checked.
      return NextResponse.json(
        { ...base, success: false, unavailable: true, error: verdict.message },
        { status: 503 },
      );
    }

    if (verdict.kind === "error") {
      return NextResponse.json({
        ...base,
        success: false,
        passed: false,
        points: 0,
        feedback: verdict.feedback,
        output: verdict.output,
        error: verdict.error,
        executionTime: verdict.executionTime,
      });
    }

    /*
     * Record completion here, server-side, with the server's own point
     * value. /api/activity refuses client-sent completions, so points
     * can't be forged.
     */
    if (verdict.passed) {
      await recordChallengeCompletion(supabase, user.id, challenge);
    }

    return NextResponse.json({
      ...base,
      success: true,
      passed: verdict.passed,
      points: verdict.passed ? challenge.points : 0,
      feedback: verdict.feedback,
      missingRequirements: verdict.missingRequirements,
      output: verdict.output,
      error: verdict.error,
      executionTime: verdict.executionTime,
    });
  } catch (error: unknown) {
    console.error("Coding challenge submission error:", error);

    return NextResponse.json(
      { success: false, unavailable: true, error: "We couldn't check your answer just now. Please try again." },
      { status: 500 },
    );
  }
}
