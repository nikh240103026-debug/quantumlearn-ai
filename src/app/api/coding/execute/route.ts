import { NextRequest, NextResponse } from "next/server";

import { runOnEngine } from "@/lib/coding-engine-server";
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

function failure(error: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ success: false, output: "", error, executionTime: 0, ...extra }, { status });
}

/*
 * Answers:
 *   200 { success, output, error, executionTime }   the program ran (success:false if it raised)
 *   4xx { success: false, error }                   the request or program was refused
 *   503 { success: false, unavailable: true, error } nothing ran; not the learner's fault
 */
export async function POST(request: NextRequest) {
  try {
    // Code execution uses server resources: signed-in users only.
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return failure("Authentication required.", 401);
    }

    const paused = await maintenancePause(user.id);
    if (paused) return paused;

    const body = await request.json().catch(() => null);
    const code = typeof body?.code === "string" ? body.code : "";

    const validationError = validateCode(code);
    if (validationError) return failure(validationError, 400);

    const outcome = await runOnEngine(code);

    if (outcome.kind === "unavailable") {
      return failure(outcome.message, 503, { unavailable: true, reason: outcome.reason });
    }

    if (outcome.kind === "rejected") {
      return failure(outcome.error, outcome.status);
    }

    return NextResponse.json({
      success: outcome.success,
      output: outcome.output,
      error: outcome.error,
      executionTime: outcome.executionTime,
    });
  } catch (error) {
    // Keep internal details on the server only.
    console.error("Coding execution proxy error:", error);
    return failure("We couldn't run your code just now. Please try again.", 500, { unavailable: true });
  }
}
