import type { AccountState, SecurityEvent } from "./types";

/*
 * Pure helpers for the account centre: naming a device from its user agent,
 * naming a security event, and the security check-up. Unit-tested.
 */

export type DeviceKind = "desktop" | "phone" | "tablet" | "app" | "unknown";

export type Device = { kind: DeviceKind; browser: string | null; os: string | null; label: string };

export function describeDevice(userAgent: string | null | undefined): Device {
  const ua = String(userAgent ?? "");
  if (!ua) return { kind: "unknown", browser: null, os: null, label: "Unknown device" };

  const os = /Windows/i.test(ua)
    ? "Windows"
    : /Android/i.test(ua)
      ? "Android"
      : /iPhone|iPod/i.test(ua)
        ? "iPhone"
        : /iPad/i.test(ua)
          ? "iPad"
          : /Mac OS X|Macintosh/i.test(ua)
            ? "Mac"
            : /CrOS/i.test(ua)
              ? "Chromebook"
              : /Linux/i.test(ua)
                ? "Linux"
                : null;

  // The phone app talks to the API without a browser.
  if (/okhttp|Expo|CFNetwork|Dalvik|QuantumLearn/i.test(ua) && !/Mozilla/i.test(ua)) {
    const phone = /CFNetwork|Darwin|iOS/i.test(ua) ? "iPhone" : os ?? "Android";
    return { kind: "app", browser: null, os: phone, label: `QuantumLearn app on ${phone}` };
  }

  // Order matters: Edge and Opera also say "Chrome", and Chrome says "Safari".
  const browser = /Edg(e|A|iOS)?\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser\//.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS\//.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : null;

  const kind: DeviceKind =
    os === "iPad" || (os === "Android" && !/Mobile/i.test(ua))
      ? "tablet"
      : os === "Android" || os === "iPhone"
        ? "phone"
        : os
          ? "desktop"
          : "unknown";

  const label = browser && os ? `${browser} on ${os}` : browser ?? os ?? "Unknown device";
  return { kind, browser, os, label };
}

const EVENT_LABELS: Record<string, string> = {
  login_success: "Signed in",
  profile_updated: "Profile updated",
  password_changed: "Password changed",
  email_change_requested: "Email change requested",
  global_logout_requested: "Signed out of all devices",
  session_revoked: "Signed a device out",
  other_sessions_revoked: "Signed out of other devices",
  push_device_removed: "Removed a phone from notifications",
  ai_history_deleted: "Deleted AI tutor history",
  data_exported: "Downloaded account data",
  sign_in_method_linked: "Added a sign-in method",
  sign_in_method_removed: "Removed a sign-in method",
  two_factor_enabled: "Turned on two-factor sign-in",
  two_factor_disabled: "Turned off two-factor sign-in",
  recovery_codes_created: "Created new recovery codes",
};

/**
 * Newer actions are stored as "security_activity" with the action in the
 * metadata, because the event_type column only accepts the original names.
 */
export function eventAction(event: Pick<SecurityEvent, "event_type" | "metadata">): string {
  const action = event.metadata?.action;
  return event.event_type === "security_activity" && typeof action === "string" ? action : event.event_type;
}

export function eventLabel(event: Pick<SecurityEvent, "event_type" | "metadata">): string {
  const action = eventAction(event);
  if (EVENT_LABELS[action]) return EVENT_LABELS[action];
  const words = action.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type EventCategory = "sign-in" | "security" | "profile" | "data";

export function eventCategory(event: Pick<SecurityEvent, "event_type" | "metadata">): EventCategory {
  const action = eventAction(event);
  if (/login|logout|session/.test(action)) return "sign-in";
  if (/profile/.test(action)) return "profile";
  if (/export|history|push_device/.test(action)) return "data";
  return "security";
}

export const isUnusual = (event: Pick<SecurityEvent, "metadata">) => event.metadata?.suspicious === true;

/* ------------------------------------------------------------- check-up */

export type CheckStatus = "good" | "improve" | "act";

export type Check = {
  id: "email" | "two-factor" | "recovery" | "password" | "devices" | "activity";
  status: CheckStatus;
  title: string;
  detail: string;
  /** The account section that fixes it. */
  section: "security" | "devices";
  action?: string;
};

const DAY = 86_400_000;
const UNUSUAL_WINDOW_DAYS = 30;
const MANY_DEVICES = 6;

export function securityCheckup(state: Pick<AccountState, "user" | "security">, now = Date.now()): Check[] {
  const { user, security } = state;
  const checks: Check[] = [];

  checks.push(
    user.emailConfirmed
      ? { id: "email", status: "good", title: "Email confirmed", detail: `We can reach you at ${user.email} if you get locked out.`, section: "security" }
      : { id: "email", status: "act", title: "Confirm your email", detail: "Open the link we emailed you, so you can recover the account.", section: "security", action: "Review" },
  );

  checks.push(
    security.twoFactor
      ? { id: "two-factor", status: "good", title: "Two-factor sign-in is on", detail: "Signing in needs a code from your authenticator app.", section: "security" }
      : { id: "two-factor", status: "improve", title: "Turn on two-factor sign-in", detail: "A stolen password alone would not be enough to get in.", section: "security", action: "Set up" },
  );

  if (security.twoFactor) {
    checks.push(
      security.recoveryCodes > 0
        ? { id: "recovery", status: security.recoveryCodes <= 2 ? "improve" : "good", title: `${security.recoveryCodes} recovery ${security.recoveryCodes === 1 ? "code" : "codes"} left`, detail: security.recoveryCodes <= 2 ? "You're running low. Create a new set." : "They let you in if you lose your phone.", section: "security", ...(security.recoveryCodes <= 2 && { action: "Create" }) }
        : { id: "recovery", status: "act", title: "Create recovery codes", detail: "Without them, losing your phone locks you out.", section: "security", action: "Create" },
    );
  }

  if (!user.hasPassword) {
    checks.push({ id: "password", status: "good", title: "No password to steal", detail: "You sign in through another provider.", section: "security" });
  } else if (security.passwordChangedAt) {
    const days = Math.floor((now - Date.parse(security.passwordChangedAt)) / DAY);
    checks.push({ id: "password", status: "good", title: "Password set", detail: days <= 0 ? "Changed today." : `Last changed ${days} ${days === 1 ? "day" : "days"} ago.`, section: "security" });
  } else {
    checks.push({ id: "password", status: "good", title: "Password set", detail: "Use one you don't use on any other site.", section: "security" });
  }

  if (security.sessions) {
    const count = security.sessions.length;
    checks.push(
      count >= MANY_DEVICES
        ? { id: "devices", status: "improve", title: `Signed in on ${count} devices`, detail: "Sign out the ones you no longer use.", section: "devices", action: "Review" }
        : { id: "devices", status: "good", title: count === 1 ? "Signed in on this device only" : `Signed in on ${count} devices`, detail: "Check the list now and then for any you don't recognise.", section: "devices" },
    );
  }

  const unusual = security.events.filter(
    (event) => isUnusual(event) && now - Date.parse(event.created_at) < UNUSUAL_WINDOW_DAYS * DAY,
  ).length;
  checks.push(
    unusual > 0
      ? { id: "activity", status: "improve", title: `${unusual} sign-${unusual === 1 ? "in" : "ins"} from a new device or network`, detail: "If one wasn't you, change your password and sign out everywhere.", section: "security", action: "Review" }
      : { id: "activity", status: "good", title: "No unusual sign-ins", detail: `Nothing out of the ordinary in the last ${UNUSUAL_WINDOW_DAYS} days.`, section: "security" },
  );

  return checks;
}

export function checkupSummary(checks: Check[]): { status: CheckStatus; headline: string } {
  const act = checks.filter((check) => check.status === "act").length;
  const improve = checks.filter((check) => check.status === "improve").length;
  if (act > 0) return { status: "act", headline: `${act} ${act === 1 ? "thing needs" : "things need"} your attention` };
  if (improve > 0) return { status: "improve", headline: `${improve} ${improve === 1 ? "way" : "ways"} to make your account safer` };
  return { status: "good", headline: "Your account is well protected" };
}

/** How complete a profile is, and what is still missing. */
export function profileCompleteness(profile: AccountState["profile"]): { percent: number; missing: string[] } {
  const fields: Array<[string, string]> = [
    ["Photo", profile.avatar_url],
    ["Name", profile.full_name],
    ["Username", profile.username],
    ["Bio", profile.bio],
    ["Institution", profile.institute],
    ["Field of study", profile.branch],
    ["Learning goal", profile.learning_goal],
    ["City", profile.city],
  ];
  const missing = fields.filter(([, value]) => !String(value ?? "").trim()).map(([label]) => label);
  return { percent: Math.round(((fields.length - missing.length) / fields.length) * 100), missing };
}

export const PASSWORD_RULES: Array<{ label: string; test: (value: string) => boolean }> = [
  { label: "8 or more characters", test: (value) => value.length >= 8 },
  { label: "An uppercase letter", test: (value) => /[A-Z]/.test(value) },
  { label: "A lowercase letter", test: (value) => /[a-z]/.test(value) },
  { label: "A number", test: (value) => /[0-9]/.test(value) },
];

export const passwordOk = (value: string) => PASSWORD_RULES.every((rule) => rule.test(value));
