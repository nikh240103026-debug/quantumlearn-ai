import "server-only";

import { getAssessmentById } from "@/lib/assessment/assessmentService";
import { FINAL_TEST_DAILY_ATTEMPTS } from "@/data/assessments";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

const DAY_MS = 24 * 60 * 60 * 1000;

/*
 * Final tests decide course certificates, so retakes are limited: otherwise
 * the answers could be found by resubmitting. Other assessments are unlimited.
 *
 * Returns a message when the limit is reached, or null.
 */
export async function finalTestLimitMessage(
  userId: string,
  assessmentId: string,
): Promise<string | null> {
  if (!getAssessmentById(assessmentId)?.finalForCourse) return null;

  const { count, error } = await createSupabaseAdminClient()
    .from("assessment_attempts")
    .select("id", { count: "exact" })
    .eq("user_id", userId)
    .eq("assessment_id", assessmentId)
    .gte("submitted_at", new Date(Date.now() - DAY_MS).toISOString())
    .limit(1);

  if (error) {
    console.error("[FINAL_TEST] attempt check:", error);
    return "The final test is temporarily unavailable. Please try again later.";
  }

  return (count ?? 0) >= FINAL_TEST_DAILY_ATTEMPTS
    ? `You've used all ${FINAL_TEST_DAILY_ATTEMPTS} attempts for today. Review the lessons and try again tomorrow.`
    : null;
}
