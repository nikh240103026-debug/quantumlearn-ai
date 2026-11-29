import "server-only";

import { createHmac } from "node:crypto";

import { getAssessmentById } from "@/lib/assessment/assessmentService";
import { getQuestionsByAssessmentId } from "@/lib/assessment/questionService";
import { seededShuffle } from "@/lib/seeded";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import type { AssessmentQuestion } from "@/types/assessmentQuestion";

/** A fixed number of questions per topic, chosen by the seed. */
export function pickPaper(assessmentId: string, seed: string): AssessmentQuestion[] {
  const bank = getQuestionsByAssessmentId(assessmentId);
  const perTopic = getAssessmentById(assessmentId)?.drawPerTopic;
  if (!perTopic) return bank;

  const topics = [...new Set(bank.map((question) => question.topic))];
  const chosen = topics.flatMap((topic) =>
    seededShuffle(bank.filter((question) => question.topic === topic), `${seed}:${topic}`).slice(0, perTopic),
  );
  return seededShuffle(chosen, seed);
}

/*
 * The learner's current paper. It depends on how many times they have
 * submitted, so it stays the same on reload and changes after each attempt,
 * and the submit route can rebuild it without storing anything.
 */
export async function currentPaper(userId: string | null, assessmentId: string): Promise<AssessmentQuestion[]> {
  if (!userId || !getAssessmentById(assessmentId)?.drawPerTopic) {
    return pickPaper(assessmentId, "preview");
  }

  const { count, error } = await createSupabaseAdminClient()
    .from("assessment_attempts")
    .select("id", { count: "exact" })
    .eq("user_id", userId)
    .eq("assessment_id", assessmentId)
    .limit(1);
  if (error) throw error;

  const seed = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")
    .update(`${userId}:${assessmentId}:${count ?? 0}`)
    .digest("hex");
  return pickPaper(assessmentId, seed);
}
