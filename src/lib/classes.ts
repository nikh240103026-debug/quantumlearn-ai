import "server-only";

import { randomInt } from "node:crypto";

import { ApiFailure, unwrap, type ApiContext } from "@/lib/api-route";

// No 0/O/1/I, so a code read aloud can be typed correctly.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newJoinCode(): string {
  return Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export async function getClass(context: ApiContext, id: string) {
  const group = unwrap(
    await context.admin.from("classes").select("id, owner_id, name, join_code").eq("id", id).maybeSingle(),
  );
  if (!group) throw new ApiFailure("Class not found.", 404);
  return group;
}

export async function getOwnClass(context: ApiContext, id: string) {
  const group = await getClass(context, id);
  // Don't reveal that someone else's class exists.
  if (group.owner_id !== context.user.id) throw new ApiFailure("Class not found.", 404);
  return group;
}

type Assignment = {
  id: string;
  kind: string;
  ref_id: string;
  title: string;
  href: string;
  due_on: string | null;
};

/** "userId:kind:refId" for every assignment a learner has finished. */
export async function completedKeys(
  context: ApiContext,
  userIds: string[],
  assignments: Assignment[],
): Promise<Set<string>> {
  const keys = new Set<string>();
  const lessons = assignments.filter((a) => a.kind === "lesson").map((a) => a.ref_id);
  const tests = assignments.filter((a) => a.kind === "assessment").map((a) => a.ref_id);
  const labs = new Map(assignments.filter((a) => a.kind === "lab").map((a) => [a.id, a.ref_id]));

  // One learner at a time stays far below the 1000-row response limit.
  await Promise.all(
    userIds.map(async (userId) => {
      const [progress, attempts, solved] = await Promise.all([
        lessons.length
          ? context.admin
              .from("user_progress")
              .select("lesson_id")
              .eq("user_id", userId)
              .eq("completed", true)
              .in("lesson_id", lessons)
          : { data: [], error: null },
        tests.length
          ? context.admin
              .from("assessment_attempts")
              .select("assessment_id")
              .eq("user_id", userId)
              .eq("passed", true)
              .in("assessment_id", tests)
          : { data: [], error: null },
        labs.size
          ? context.admin
              .from("class_lab_results")
              .select("assignment_id")
              .eq("user_id", userId)
              .not("solved_at", "is", null)
              .in("assignment_id", [...labs.keys()])
          : { data: [], error: null },
      ]);

      for (const row of unwrap(progress) ?? []) keys.add(`${userId}:lesson:${row.lesson_id}`);
      for (const row of unwrap(attempts) ?? []) keys.add(`${userId}:assessment:${row.assessment_id}`);
      for (const row of unwrap(solved) ?? []) keys.add(`${userId}:lab:${labs.get(row.assignment_id)}`);
    }),
  );

  return keys;
}

export async function getAssignments(context: ApiContext, classIds: string[]) {
  if (!classIds.length) return [];
  return (
    unwrap(
      await context.admin
        .from("class_assignments")
        .select("id, class_id, kind, ref_id, title, href, due_on")
        .in("class_id", classIds)
        .order("created_at"),
    ) ?? []
  );
}
