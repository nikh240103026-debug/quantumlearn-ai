import { describe, expect, it } from "vitest";

import { checkupSummary, describeDevice, eventCategory, eventLabel, passwordOk, profileCompleteness, securityCheckup } from "@/lib/account/insight";
import { DEFAULTS, mergeSettings, readSettings, settingsProblem } from "@/lib/account/settings";
import type { AccountState } from "@/lib/account/types";

const NOW = Date.parse("2026-12-11T12:00:00Z");

function state(overrides: { user?: Partial<AccountState["user"]>; security?: Partial<AccountState["security"]> } = {}) {
  return {
    user: {
      id: "u", email: "a@b.c", emailConfirmed: true, pendingEmail: null, createdAt: "2026-01-01T00:00:00Z",
      lastSignInAt: null, hasPassword: true, termsAcceptedAt: null, termsVersion: null, ...overrides.user,
    },
    security: {
      twoFactor: false, recoveryCodes: 0, passwordChangedAt: null, sessions: [], methods: [], events: [],
      pushDevices: [], googleAvailable: false, ...overrides.security,
    },
  } satisfies Pick<AccountState, "user" | "security">;
}

const session = (id: string) => ({ id, current: id === "1", createdAt: "2026-12-01T00:00:00Z", lastActiveAt: "2026-12-10T00:00:00Z", userAgent: null, ip: null, twoFactor: false });

describe("device names", () => {
  it("names common browsers", () => {
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toMatchObject({ label: "Chrome on Windows", kind: "desktop" });
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0").label).toBe("Edge on Windows");
    expect(describeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15").label).toBe("Safari on Mac");
    expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")).toMatchObject({ label: "Safari on iPhone", kind: "phone" });
    expect(describeDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")).toMatchObject({ label: "Chrome on Android", kind: "phone" });
    expect(describeDevice("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36").kind).toBe("tablet");
    expect(describeDevice("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0").label).toBe("Firefox on Linux");
  });

  it("recognises the phone app and copes with nothing", () => {
    expect(describeDevice("okhttp/4.12.0")).toMatchObject({ kind: "app", label: "QuantumLearn app on Android" });
    expect(describeDevice("QuantumLearn/1 CFNetwork/1490 Darwin/23.0").label).toBe("QuantumLearn app on iPhone");
    expect(describeDevice(null).label).toBe("Unknown device");
    expect(describeDevice("").kind).toBe("unknown");
  });
});

describe("activity", () => {
  it("labels stored and newer events", () => {
    expect(eventLabel({ event_type: "login_success", metadata: {} })).toBe("Signed in");
    expect(eventLabel({ event_type: "security_activity", metadata: { action: "session_revoked" } })).toBe("Signed a device out");
    expect(eventLabel({ event_type: "something_new", metadata: null })).toBe("Something new");
    expect(eventLabel({ event_type: "security_activity", metadata: null })).toBe("Security activity");
  });

  it("sorts events into filters", () => {
    expect(eventCategory({ event_type: "login_success", metadata: null })).toBe("sign-in");
    expect(eventCategory({ event_type: "security_activity", metadata: { action: "other_sessions_revoked" } })).toBe("sign-in");
    expect(eventCategory({ event_type: "profile_updated", metadata: null })).toBe("profile");
    expect(eventCategory({ event_type: "security_activity", metadata: { action: "data_exported" } })).toBe("data");
    expect(eventCategory({ event_type: "password_changed", metadata: null })).toBe("security");
  });
});

describe("security check-up", () => {
  it("asks an unprotected account to add two-factor", () => {
    const checks = securityCheckup(state(), NOW);
    expect(checks.find((check) => check.id === "two-factor")).toMatchObject({ status: "improve", action: "Set up" });
    expect(checks.some((check) => check.id === "recovery")).toBe(false);
    expect(checkupSummary(checks)).toMatchObject({ status: "improve" });
  });

  it("is satisfied by a well protected account", () => {
    const checks = securityCheckup(state({ security: { twoFactor: true, recoveryCodes: 8, sessions: [session("1")], passwordChangedAt: "2026-12-01T12:00:00Z" } }), NOW);
    expect(checks.every((check) => check.status === "good")).toBe(true);
    expect(checks.find((check) => check.id === "password")?.detail).toBe("Last changed 10 days ago.");
    expect(checks.find((check) => check.id === "devices")?.title).toBe("Signed in on this device only");
    expect(checkupSummary(checks)).toEqual({ status: "good", headline: "Your account is well protected" });
  });

  it("treats missing recovery codes and an unconfirmed email as urgent", () => {
    const checks = securityCheckup(state({ user: { emailConfirmed: false }, security: { twoFactor: true, recoveryCodes: 0 } }), NOW);
    expect(checks.find((check) => check.id === "email")?.status).toBe("act");
    expect(checks.find((check) => check.id === "recovery")?.status).toBe("act");
    expect(checkupSummary(checks).headline).toBe("2 things need your attention");
  });

  it("warns about few codes, many devices and recent unusual sign-ins only", () => {
    const unusual = (created_at: string) => ({ id: created_at, event_type: "login_success", ip_address: null, user_agent: null, metadata: { suspicious: true }, created_at });
    const checks = securityCheckup(
      state({ security: { twoFactor: true, recoveryCodes: 2, sessions: ["1", "2", "3", "4", "5", "6"].map(session), events: [unusual("2026-12-10T00:00:00Z"), unusual("2026-09-01T00:00:00Z")] } }),
      NOW,
    );
    expect(checks.find((check) => check.id === "recovery")?.status).toBe("improve");
    expect(checks.find((check) => check.id === "devices")).toMatchObject({ status: "improve", section: "devices" });
    expect(checks.find((check) => check.id === "activity")?.title).toBe("1 sign-in from a new device or network");
  });

  it("leaves devices out when the list is unavailable, and knows provider-only accounts", () => {
    const checks = securityCheckup(state({ user: { hasPassword: false }, security: { sessions: null } }), NOW);
    expect(checks.some((check) => check.id === "devices")).toBe(false);
    expect(checks.find((check) => check.id === "password")?.title).toBe("No password to steal");
  });
});

describe("profile and password", () => {
  it("measures completeness", () => {
    const empty = { full_name: "", username: "", bio: "", city: "", institute: "", branch: "", phone: "", learning_goal: "", learning_level: "beginner", age: "", gender: "", role: "student", avatar_url: "" };
    expect(profileCompleteness(empty)).toMatchObject({ percent: 0 });
    expect(profileCompleteness({ ...empty, full_name: "A", username: "a_b", bio: " " })).toEqual({ percent: 25, missing: ["Photo", "Bio", "Institution", "Field of study", "Learning goal", "City"] });
  });

  it("checks password rules", () => {
    expect(passwordOk("Abcdefg1")).toBe(true);
    expect(passwordOk("abcdefg1")).toBe(false);
    expect(passwordOk("Abcdefgh")).toBe(false);
    expect(passwordOk("Abc1")).toBe(false);
  });
});

describe("settings", () => {
  it("fills in defaults and ignores bad stored values", () => {
    expect(readSettings(null)).toEqual(DEFAULTS);
    const read = readSettings({
      notification_preferences: { achievements: false, question_replies: "yes" },
      learning_preferences: { daily_goal_minutes: 9999, preferred_difficulty: "impossible" },
      ai_tutor_preferences: { language: "hi", response_style: "detailed" },
      privacy_settings: { profile_visibility: "public", show_username: false },
    });
    expect(read.notifications).toMatchObject({ achievements: false, question_replies: true });
    expect(read.learning).toMatchObject({ daily_goal_minutes: 30, preferred_difficulty: "adaptive" });
    expect(read.ai).toMatchObject({ language: "hi", response_style: "detailed" });
    expect(read.privacy).toEqual({ profile_visibility: "public", show_username: false });
  });

  it("explains values that can't be saved", () => {
    expect(settingsProblem("learning", { daily_goal_minutes: 2 })).toMatch(/5 to 240/);
    expect(settingsProblem("learning", { daily_goal_minutes: 45 })).toBeNull();
    expect(settingsProblem("learning", { preferred_difficulty: "x" })).toBeTruthy();
    expect(settingsProblem("ai", { language: "xx" })).toBeTruthy();
    expect(settingsProblem("ai", { language: "en", response_style: "concise" })).toBeNull();
    expect(settingsProblem("privacy", { profile_visibility: "friends" })).toBeTruthy();
    expect(settingsProblem("notifications", "nope")).toBeTruthy();
    expect(settingsProblem("notifications", [])).toBeTruthy();
  });

  it("merges a partial change over what is stored and drops unknown keys", () => {
    const merged = mergeSettings("notifications", { achievements: false, study_reminders: true, kept_by_server: 1 }, { practice_results: false, hacked: "<script>", achievements: "no" });
    expect(merged).toMatchObject({ achievements: false, study_reminders: true, practice_results: false, kept_by_server: 1 });
    expect("hacked" in merged).toBe(false);
  });

  it("keeps old app keys only as booleans", () => {
    expect(mergeSettings("privacy", {}, { show_learning_progress: true, profile_visibility: "public" })).toMatchObject({ show_learning_progress: true, profile_visibility: "public", show_username: true });
    expect("security_alerts" in mergeSettings("notifications", {}, { security_alerts: "off" })).toBe(false);
  });

  it("keeps a daily goal saved by onboarding when another setting changes", () => {
    expect(mergeSettings("learning", { daily_goal_minutes: 45 }, { show_completed_lessons: false })).toMatchObject({ daily_goal_minutes: 45, show_completed_lessons: false });
  });
});
