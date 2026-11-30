/*
 * Spaced repetition: a remembered card comes back after a growing gap,
 * a forgotten one comes back in ten minutes.
 */
export type Grade = "again" | "good" | "easy";

const DAY_MS = 24 * 60 * 60 * 1000;
const AGAIN_MS = 10 * 60 * 1000;
const MAX_DAYS = 365;

export function nextReview(intervalDays: number, grade: Grade, now = Date.now()) {
  if (grade === "again") {
    return { interval_days: 0, due_at: new Date(now + AGAIN_MS).toISOString() };
  }

  const days =
    grade === "good"
      ? Math.max(1, Math.round(intervalDays * 2))
      : Math.max(3, Math.round(intervalDays * 3));
  const interval = Math.min(MAX_DAYS, days);

  return { interval_days: interval, due_at: new Date(now + interval * DAY_MS).toISOString() };
}
