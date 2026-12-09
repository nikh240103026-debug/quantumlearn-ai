import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/*
 * Platform switches stored in `platform_settings` and changed from
 * /admin/settings. Every switch listed here is enforced somewhere in the
 * app; a key that nothing reads must not be offered in the admin UI.
 *
 * Reads are cached briefly per server instance so hot paths (every API
 * call checks maintenance mode) don't hit the database each time.
 * If the table can't be read, the defaults apply: the site stays up.
 */

export type PlatformSettings = {
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  aiTutorEnabled: boolean;
  quantumLabEnabled: boolean;
  practiceEnabled: boolean;
};

export type SettingKey = keyof PlatformSettings;

export const SETTING_DEFAULTS: PlatformSettings = {
  maintenanceMode: false,
  allowRegistrations: true,
  aiTutorEnabled: true,
  quantumLabEnabled: true,
  practiceEnabled: true,
};

/** What each switch does, shown in the admin UI. */
export const SETTING_INFO: Record<SettingKey, { label: string; description: string; group: "Availability" | "Features"; dangerWhen: boolean }> = {
  maintenanceMode: {
    label: "Maintenance mode",
    description: "Learners can still read pages, but progress, practice, AI, lab runs and posts are paused with a maintenance message. Notes and flashcards save straight to the database and keep working. Admins are not affected.",
    group: "Availability",
    dangerWhen: true,
  },
  allowRegistrations: {
    label: "Allow new sign-ups",
    description: "When off, the sign-up page tells visitors that registration is closed. Existing accounts can still sign in. The mobile app and Google sign-in on the login page can still create accounts.",
    group: "Availability",
    dangerWhen: false,
  },
  aiTutorEnabled: {
    label: "AI Tutor",
    description: "When off, every AI feature (tutor chat, lesson summaries, translations, flashcard suggestions) answers that the AI is paused. Translations made earlier still show.",
    group: "Features",
    dangerWhen: false,
  },
  quantumLabEnabled: {
    label: "Quantum Lab server runs",
    description: "When off, circuits can't be sent to the server simulators. The in-browser simulator keeps working.",
    group: "Features",
    dangerWhen: false,
  },
  practiceEnabled: {
    label: "Practice questions",
    description: "When off, practice sessions can't be started or graded.",
    group: "Features",
    dangerWhen: false,
  },
};

export const SETTING_KEYS = Object.keys(SETTING_DEFAULTS) as SettingKey[];

export function isSettingKey(value: unknown): value is SettingKey {
  return typeof value === "string" && (SETTING_KEYS as string[]).includes(value);
}

const TTL_MS = 15_000;
let cache: { at: number; value: PlatformSettings } | null = null;

export function clearPlatformSettingsCache() {
  cache = null;
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;

  const value: PlatformSettings = { ...SETTING_DEFAULTS };
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("platform_settings")
      .select("key, value")
      .in("key", SETTING_KEYS);
    if (error) throw error;
    for (const row of data ?? []) {
      if (isSettingKey(row.key) && typeof row.value === "boolean") value[row.key] = row.value;
    }
  } catch (error) {
    console.error("[PLATFORM_SETTINGS] read failed, using defaults", error);
    // Don't cache a failure for long: retry soon.
    cache = { at: Date.now() - TTL_MS + 3_000, value };
    return value;
  }

  cache = { at: Date.now(), value };
  return value;
}

export async function getSetting<K extends SettingKey>(key: K): Promise<PlatformSettings[K]> {
  return (await getPlatformSettings())[key];
}

export const MAINTENANCE_MESSAGE = "QuantumLearn is under maintenance right now. You can keep reading, but saving is paused for a few minutes.";
export const FEATURE_OFF_MESSAGE: Record<Exclude<SettingKey, "maintenanceMode" | "allowRegistrations">, string> = {
  aiTutorEnabled: "The AI Tutor is paused for now. Please try again later.",
  quantumLabEnabled: "Server simulators are paused for now. The in-browser simulator still works.",
  practiceEnabled: "Practice is paused for now. Please try again later.",
};
