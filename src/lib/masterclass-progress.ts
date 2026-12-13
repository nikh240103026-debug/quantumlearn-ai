import "server-only";

import { ApiFailure, unwrap } from "@/lib/api-route";
import { findLecture } from "@/lib/masterclass";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

type Saved = {
  watched_at: string | null;
  quiz_best: number | null;
  quiz_total: number | null;
  quiz_attempts: number;
  quiz_passed_at: string | null;
  lab_attempts: number;
  lab_passed_at: string | null;
};

export function lectureFrom(code: string) {
  const found = findLecture(code);
  if (!found) throw new ApiFailure("Lecture not found.", 404);
  return found;
}

/**
 * Reads the learner's row for a lecture, applies a change and writes it back,
 * with the service role (learners can't write progress themselves).
 */
export async function updateProgress(userId: string, code: string, change: (saved: Saved | null) => Partial<Saved>) {
  const admin = createSupabaseAdminClient();
  const saved = unwrap(
    await admin
      .from("masterclass_progress")
      .select("watched_at, quiz_best, quiz_total, quiz_attempts, quiz_passed_at, lab_attempts, lab_passed_at")
      .eq("user_id", userId)
      .eq("code", code)
      .maybeSingle(),
  ) as Saved | null;
  unwrap(await admin.from("masterclass_progress").upsert({ user_id: userId, code, ...change(saved) }));
}
