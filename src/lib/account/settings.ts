import { languageName } from "@/lib/languages";

import type { AccountSettings, AiPrefs, LearningPrefs, NotificationPrefs, PrivacyPrefs, SettingsGroup } from "./types";

/*
 * The preferences a person can change, their defaults, and the checks every
 * saved value goes through. Pure: used by the server (to validate) and by
 * the pages (for defaults), and unit-tested.
 *
 * Only preferences that something enforces belong here. A switch that
 * changes nothing is worse than no switch.
 */

export const COLUMN: Record<SettingsGroup, string> = {
  notifications: "notification_preferences",
  learning: "learning_preferences",
  ai: "ai_tutor_preferences",
  privacy: "privacy_settings",
};

export const GROUP_BY_COLUMN = Object.fromEntries(
  Object.entries(COLUMN).map(([group, column]) => [column, group]),
) as Record<string, SettingsGroup>;

export const DEFAULTS: AccountSettings = {
  notifications: {
    question_replies: true,
    achievements: true,
    course_completion: true,
    practice_results: true,
    new_challenges: true,
    platform_announcements: true,
    // Emails are off until the learner asks for them.
    study_reminders: false,
    email_updates: true,
  },
  learning: { daily_goal_minutes: 30, preferred_difficulty: "adaptive", show_completed_lessons: true },
  ai: { response_style: "balanced", show_follow_up_suggestions: true, language: "en" },
  privacy: { profile_visibility: "private", show_username: true },
};

export const DAILY_GOAL = { min: 5, max: 240 };

/**
 * Keys an older app version may still send or that are already stored.
 * They are kept as they are (if boolean) so nothing is lost, but no page
 * offers them.
 */
const LEGACY_BOOLEANS: Record<SettingsGroup, string[]> = {
  notifications: ["security_alerts", "learning_reminders", "ai_tutor_updates"],
  learning: [],
  ai: [],
  privacy: ["show_learning_progress"],
};

type Raw = Record<string, unknown>;

export function asRecord(value: unknown): Raw {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};
}

const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

function readNotifications(raw: Raw): NotificationPrefs {
  const d = DEFAULTS.notifications;
  return {
    question_replies: bool(raw.question_replies, d.question_replies),
    achievements: bool(raw.achievements, d.achievements),
    course_completion: bool(raw.course_completion, d.course_completion),
    practice_results: bool(raw.practice_results, d.practice_results),
    new_challenges: bool(raw.new_challenges, d.new_challenges),
    platform_announcements: bool(raw.platform_announcements, d.platform_announcements),
    study_reminders: bool(raw.study_reminders, d.study_reminders),
    email_updates: bool(raw.email_updates, d.email_updates),
  };
}

function readLearning(raw: Raw): LearningPrefs {
  const d = DEFAULTS.learning;
  const goal = Number(raw.daily_goal_minutes);
  return {
    daily_goal_minutes:
      Number.isInteger(goal) && goal >= DAILY_GOAL.min && goal <= DAILY_GOAL.max ? goal : d.daily_goal_minutes,
    preferred_difficulty: oneOf(raw.preferred_difficulty, ["adaptive", "easy", "medium", "hard"] as const, d.preferred_difficulty),
    show_completed_lessons: bool(raw.show_completed_lessons, d.show_completed_lessons),
  };
}

function readAi(raw: Raw): AiPrefs {
  const d = DEFAULTS.ai;
  return {
    response_style: oneOf(raw.response_style, ["concise", "balanced", "detailed"] as const, d.response_style),
    show_follow_up_suggestions: bool(raw.show_follow_up_suggestions, d.show_follow_up_suggestions),
    language: raw.language === "en" || languageName(raw.language) ? String(raw.language) : d.language,
  };
}

function readPrivacy(raw: Raw): PrivacyPrefs {
  const d = DEFAULTS.privacy;
  return {
    profile_visibility: oneOf(raw.profile_visibility, ["private", "public"] as const, d.profile_visibility),
    show_username: bool(raw.show_username, d.show_username),
  };
}

const READERS = { notifications: readNotifications, learning: readLearning, ai: readAi, privacy: readPrivacy };

/** A stored settings row as the pages use it: every key present and valid. */
export function readSettings(row: unknown): AccountSettings {
  const columns = asRecord(row);
  return {
    notifications: readNotifications(asRecord(columns[COLUMN.notifications])),
    learning: readLearning(asRecord(columns[COLUMN.learning])),
    ai: readAi(asRecord(columns[COLUMN.ai])),
    privacy: readPrivacy(asRecord(columns[COLUMN.privacy])),
  };
}

/** Why `incoming` can't be saved, in words for the person, or null. */
export function settingsProblem(group: SettingsGroup, incoming: unknown): string | null {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return "Those settings couldn't be read.";
  const raw = incoming as Raw;

  if (group === "learning" && "daily_goal_minutes" in raw) {
    const goal = Number(raw.daily_goal_minutes);
    if (!Number.isInteger(goal) || goal < DAILY_GOAL.min || goal > DAILY_GOAL.max) {
      return `Daily goal must be a whole number from ${DAILY_GOAL.min} to ${DAILY_GOAL.max} minutes.`;
    }
  }
  if (group === "learning" && "preferred_difficulty" in raw && !["adaptive", "easy", "medium", "hard"].includes(String(raw.preferred_difficulty))) {
    return "Choose a difficulty from the list.";
  }
  if (group === "ai" && "response_style" in raw && !["concise", "balanced", "detailed"].includes(String(raw.response_style))) {
    return "Choose a response style from the list.";
  }
  if (group === "ai" && "language" in raw && raw.language !== "en" && !languageName(raw.language)) {
    return "Choose a language from the list.";
  }
  if (group === "privacy" && "profile_visibility" in raw && !["private", "public"].includes(String(raw.profile_visibility))) {
    return "Choose who can see your profile.";
  }
  return null;
}

/**
 * What to store for one group: the stored value with the valid parts of
 * `incoming` laid over it. Unknown keys from the client are dropped; keys
 * already stored are kept.
 */
export function mergeSettings(group: SettingsGroup, stored: unknown, incoming: unknown): Raw {
  const before = asRecord(stored);
  const raw = asRecord(incoming);
  const read = READERS[group] as (raw: Raw) => unknown;

  // An incoming value counts only if it survives validation unchanged;
  // otherwise the stored value stays, never the default.
  const accepted: Raw = {};
  for (const [key, value] of Object.entries(raw)) {
    const checked = (read({ [key]: value }) as Raw)[key];
    if (checked !== undefined && String(checked) === String(value)) accepted[key] = checked;
  }
  const known = read({ ...before, ...accepted }) as Raw;

  const legacy: Raw = {};
  for (const key of LEGACY_BOOLEANS[group]) {
    const value = key in raw ? raw[key] : before[key];
    if (typeof value === "boolean") legacy[key] = value;
  }

  return { ...before, ...legacy, ...known };
}
