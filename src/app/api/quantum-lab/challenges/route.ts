import { NextResponse } from "next/server";

import { ApiFailure, readBody, withUser } from "@/lib/api-route";
import { isMissingTableError } from "@/lib/supabase-errors";
import { CHALLENGES } from "@/lib/quantum/challenges";
import { LAB_STORAGE_MISSING } from "@/lib/quantum/lab-storage";

export const dynamic = "force-dynamic";

const KNOWN = new Set(CHALLENGES.map((challenge) => challenge.id));

/** The signed-in learner's challenge progress. */
export async function GET() {
  return withUser("lab-challenges-get", async ({ supabase, user }) => {
    const { data, error } = await supabase
      .from("quantum_lab_challenge_progress")
      .select("challenge_id, attempts, completed_at, best_gate_count, used_solution")
      .eq("user_id", user.id);

    if (error) {
      if (isMissingTableError(error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      throw error;
    }

    return { progress: data ?? [] };
  }, { allowDuringMaintenance: true });
}

/** Record an attempt: { challengeId, passed, gateCount, usedSolution }. */
export async function POST(request: Request) {
  return withUser("lab-challenges-post", async ({ supabase, user }) => {
    const body = await readBody(request);
    const challengeId = typeof body.challengeId === "string" ? body.challengeId : "";

    if (!KNOWN.has(challengeId)) throw new ApiFailure("Unknown challenge.", 400);

    const passed = body.passed === true;
    const usedSolution = body.usedSolution === true;
    const gateCount =
      typeof body.gateCount === "number" && Number.isInteger(body.gateCount) && body.gateCount >= 0 && body.gateCount < 10000
        ? body.gateCount
        : null;

    const existing = await supabase
      .from("quantum_lab_challenge_progress")
      .select("attempts, completed_at, best_gate_count, used_solution")
      .eq("user_id", user.id)
      .eq("challenge_id", challengeId)
      .maybeSingle();

    if (existing.error) {
      if (isMissingTableError(existing.error)) return NextResponse.json(LAB_STORAGE_MISSING, { status: 503 });
      throw existing.error;
    }

    const previous = existing.data;
    const best =
      passed && gateCount !== null
        ? Math.min(gateCount, previous?.best_gate_count ?? Number.POSITIVE_INFINITY)
        : previous?.best_gate_count ?? null;

    const row = {
      user_id: user.id,
      challenge_id: challengeId,
      attempts: Math.min((previous?.attempts ?? 0) + 1, 1_000_000),
      completed_at: previous?.completed_at ?? (passed ? new Date().toISOString() : null),
      best_gate_count: best,
      used_solution: Boolean(previous?.used_solution) || usedSolution,
    };

    const { error } = await supabase
      .from("quantum_lab_challenge_progress")
      .upsert(row, { onConflict: "user_id,challenge_id" });

    if (error) throw error;

    return { progress: row };
  });
}
