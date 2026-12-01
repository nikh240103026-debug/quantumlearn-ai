import type { User } from "@supabase/supabase-js";

// Stored in the user's auth metadata, so it follows them across devices.
export const ONBOARDING_FLAG = "onboarding_done";

const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;

// Only new accounts are sent to /welcome; existing learners aren't interrupted.
export function needsOnboarding(user: User): boolean {
  return (
    user.user_metadata?.[ONBOARDING_FLAG] !== true &&
    Date.now() - Date.parse(user.created_at) < NEW_ACCOUNT_MS
  );
}

export const LEVELS = [
  { value: "beginner", label: "Beginner", hint: "New to quantum computing" },
  { value: "basic", label: "Basic", hint: "I know what a qubit is" },
  { value: "intermediate", label: "Intermediate", hint: "I can read a circuit" },
  { value: "advanced", label: "Advanced", hint: "I write quantum programs" },
] as const;

export const GOALS = [
  "Learn the fundamentals",
  "Support my studies",
  "Prepare for a career",
  "Do research",
  "Build quantum programs",
] as const;

export const DAILY_MINUTES = [15, 30, 45, 60] as const;

export function startingPoint(level: string): { href: string; title: string; text: string } {
  if (level === "advanced") {
    return {
      href: "/practice/assessment",
      title: "Take an assessment",
      text: "Find out where you stand, then fill the gaps.",
    };
  }
  if (level === "intermediate") {
    return {
      href: "/practice",
      title: "Start with practice",
      text: "Answer questions and get your next topic from the results.",
    };
  }
  return {
    href: "/courses",
    title: "Start with a course",
    text: "Enroll and work through the lessons in order.",
  };
}
