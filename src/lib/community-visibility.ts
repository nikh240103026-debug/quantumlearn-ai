/*
 * Community questions an admin hid (status "hidden" in /admin) disappear
 * for everyone except their author and admins. Hidden questions can't be
 * answered, voted on or changed by learners, so nothing un-hides them.
 */

export const HIDDEN_QUESTION_STATUS = "hidden";

export const HIDDEN_QUESTION_MESSAGE = "A moderator hid this question, so it can't be changed.";

export function canSeeQuestion(
  question: { status?: string | null; user_id?: string | null },
  viewerId: string,
  role: string | null | undefined,
): boolean {
  return question.status !== HIDDEN_QUESTION_STATUS || question.user_id === viewerId || role === "admin";
}
