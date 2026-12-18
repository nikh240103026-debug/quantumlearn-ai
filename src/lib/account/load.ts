import "server-only";

import { createHash } from "node:crypto";
import type { User } from "@supabase/supabase-js";

import type { ApiContext } from "@/lib/api-route";
import { paymentsEnabled } from "@/lib/billing";
import { getMembership } from "@/lib/premium";
import { currentSessionId } from "@/lib/supabase-server";

import { readSettings } from "./settings";
import { hasPassword } from "./verify";
import type { AccountOrder, AccountProfile, AccountSession, AccountState, PushDevice, SecurityEvent, SignInMethod, StoredData } from "./types";

/*
 * Everything the account centre shows, read in one parallel round.
 *
 * Each part is optional: a table that is missing or unreadable (for example
 * a migration that hasn't been run yet) leaves its part empty and is logged,
 * so one failure never takes the whole page down.
 */

type Loader = Pick<ApiContext, "user" | "supabase" | "admin">;
type Result<T> = { data: T | null; error: { message: string } | null };

async function part<T>(label: string, query: PromiseLike<Result<T>>): Promise<T | null> {
  try {
    const { data, error } = await query;
    if (error) {
      console.error("[ACCOUNT_LOAD]", label, error.message);
      return null;
    }
    return data;
  } catch (error) {
    console.error("[ACCOUNT_LOAD]", label, error);
    return null;
  }
}

/** What we hold about a person, as shown before they download or delete it. */
const STORED: Array<[key: string, label: string, table: string, column: string]> = [
  ["enrollments", "Course enrolments", "course_enrollments", "user_id"],
  ["lessons", "Lesson progress records", "user_progress", "user_id"],
  ["practice", "Practice results", "practice_results", "user_id"],
  ["assessments", "Assessment attempts", "assessment_attempts", "user_id"],
  ["certificates", "Certificates", "certificates", "user_id"],
  ["notes", "Lesson notes", "lesson_notes", "user_id"],
  ["flashcards", "Flashcards", "flashcards", "user_id"],
  ["circuits", "Quantum Lab circuits", "quantum_lab_circuits", "user_id"],
  ["conversations", "AI tutor conversations", "ai_conversations", "user_id"],
  ["questions", "Community questions", "community_questions", "user_id"],
  ["answers", "Community answers", "community_answers", "user_id"],
  ["tickets", "Support requests", "support_tickets", "user_id"],
  ["orders", "Payments", "orders", "user_id"],
];

export const pushDeviceId = (token: string) => createHash("sha256").update(token).digest("hex").slice(0, 24);

const text = (value: unknown) => (typeof value === "string" ? value : "");

function readProfile(row: Record<string, unknown> | null): AccountProfile {
  const profile = row ?? {};
  return {
    full_name: text(profile.full_name),
    username: text(profile.username),
    bio: text(profile.bio),
    city: text(profile.city),
    institute: text(profile.institute),
    branch: text(profile.branch),
    phone: text(profile.phone),
    learning_goal: text(profile.learning_goal),
    learning_level: text(profile.learning_level) || text(profile.quantum_experience) || "beginner",
    age: profile.age ? String(profile.age) : "",
    gender: text(profile.gender) || "prefer_not_to_say",
    role: text(profile.role) || "student",
    avatar_url: text(profile.avatar_url),
  };
}

function readMethods(user: User): SignInMethod[] {
  return (user.identities ?? []).map((identity) => ({
    id: identity.identity_id ?? identity.id,
    provider: identity.provider,
    email: typeof identity.identity_data?.email === "string" ? identity.identity_data.email : null,
    createdAt: identity.created_at ?? null,
    lastUsedAt: identity.last_sign_in_at ?? null,
  }));
}

export async function loadSessions({ user, supabase, admin }: Loader): Promise<AccountSession[] | null> {
  const [rows, current] = await Promise.all([
    part<Array<{ id: string; created_at: string; last_active_at: string; user_agent: string | null; ip: string | null; aal: string | null }>>(
      "sessions",
      admin.rpc("account_list_sessions", { p_user_id: user.id }),
    ),
    currentSessionId(supabase),
  ]);
  if (!rows) return null;

  return rows
    .map((row) => ({
      id: row.id,
      current: row.id === current,
      createdAt: row.created_at,
      lastActiveAt: row.last_active_at ?? row.created_at,
      userAgent: row.user_agent,
      ip: row.ip,
      twoFactor: row.aal === "aal2",
    }))
    .sort((a, b) => Number(b.current) - Number(a.current) || Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt));
}

export async function loadSecurityEvents({ user, supabase }: Loader, limit = 50): Promise<SecurityEvent[]> {
  const rows = await part<SecurityEvent[]>(
    "events",
    supabase
      .from("security_events")
      .select("id, event_type, ip_address, user_agent, metadata, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit),
  );
  return rows ?? [];
}

export async function loadAccount(loader: Loader): Promise<AccountState> {
  const { user, supabase, admin } = loader;

  const [profile, settings, sessions, events, codes, tokens, orders, plus, member, passwordEvent, counts, membership] = await Promise.all([
    part<Record<string, unknown>>("profile", supabase.from("profiles").select("*").eq("id", user.id).maybeSingle()),
    part<Record<string, unknown>>("settings", supabase.from("account_settings").select("*").eq("user_id", user.id).maybeSingle()),
    loadSessions(loader),
    loadSecurityEvents(loader),
    part<Array<{ user_id: string }>>("recovery codes", admin.from("mfa_recovery_codes").select("user_id").eq("user_id", user.id)),
    part<Array<{ token: string; platform: "android" | "ios"; updated_at: string }>>(
      "push devices",
      admin.from("push_tokens").select("token, platform, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }),
    ),
    part<AccountOrder[]>(
      "orders",
      admin
        .from("orders")
        .select("id, title, amount_paise, status, created_at, paid_at, access_until, kind")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ),
    part<boolean>("plus", admin.rpc("has_plus", { p_user_id: user.id })),
    part<{ nickname: string; blocked: boolean }>(
      "leaderboard",
      admin.from("leaderboard_members").select("nickname, blocked").eq("user_id", user.id).maybeSingle(),
    ),
    part<{ created_at: string }>(
      "password change",
      supabase
        .from("security_events")
        .select("created_at")
        .eq("user_id", user.id)
        .eq("event_type", "password_changed")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
    Promise.all(
      STORED.map(async ([key, label, table, column]): Promise<StoredData | null> => {
        try {
          const { count, error } = await admin.from(table).select("*", { count: "exact", head: true }).eq(column, user.id);
          return error ? null : { key, label, count: count ?? 0 };
        } catch {
          return null;
        }
      }),
    ),
    getMembership(user.id),
  ]);

  const paidPlus = ((orders ?? []) as Array<AccountOrder & { kind?: string }>)
    .filter((order) => order.kind === "plus" && order.status === "paid" && order.access_until)
    .map((order) => order.access_until as string)
    .sort()
    .at(-1);

  const authUser = user as User & { new_email?: string | null };
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const pushDevices: PushDevice[] = (tokens ?? []).map((row) => ({
    id: pushDeviceId(row.token),
    platform: row.platform,
    lastSeenAt: row.updated_at,
  }));

  return {
    user: {
      id: user.id,
      email: user.email ?? "",
      emailConfirmed: Boolean(user.email_confirmed_at),
      pendingEmail: authUser.new_email || null,
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at ?? null,
      hasPassword: hasPassword(user),
      termsAcceptedAt: text(metadata.terms_accepted_at) || null,
      termsVersion: text(metadata.terms_version) || null,
    },
    profile: readProfile(profile),
    settings: readSettings(settings),
    security: {
      twoFactor: Boolean(user.factors?.some((factor) => factor.status === "verified")),
      recoveryCodes: codes?.length ?? 0,
      passwordChangedAt: passwordEvent?.created_at ?? null,
      sessions,
      methods: readMethods(user),
      events,
      pushDevices,
      googleAvailable: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
    },
    billing: {
      paymentsEnabled: paymentsEnabled(),
      plus: Boolean(plus),
      plusUntil: plus && paidPlus ? paidPlus : null,
      premium: membership,
      orders: (orders ?? []).map(({ id, title, amount_paise, status, created_at, paid_at, access_until }) => ({
        id, title, amount_paise, status, created_at, paid_at, access_until,
      })),
    },
    privacy: {
      leaderboardNickname: member?.nickname ?? null,
      leaderboardBlocked: Boolean(member?.blocked),
    },
    data: counts.filter((item): item is StoredData => item !== null),
  };
}

/* ------------------------------------------------------------ recording */

export function requestMeta(request: Request) {
  // The first x-forwarded-for entry is whatever the client sent, so it can be
  // forged. Prefer x-real-ip (set by the host), then the last forwarded entry.
  const forwarded = request.headers.get("x-forwarded-for");
  return {
    ip: request.headers.get("x-real-ip")?.trim() || forwarded?.split(",").pop()?.trim() || null,
    userAgent: request.headers.get("user-agent") || null,
  };
}

/**
 * Adds a line to the person's security activity. Never throws: a failed log
 * entry must not undo the action it describes.
 */
export async function recordActivity(
  { supabase, user }: Pick<ApiContext, "supabase" | "user">,
  request: Request,
  action: string,
  details: Record<string, string | number | boolean> = {},
): Promise<void> {
  try {
    const { ip, userAgent } = requestMeta(request);
    const { error } = await supabase.from("security_events").insert({
      user_id: user.id,
      event_type: "security_activity",
      ip_address: ip,
      user_agent: userAgent,
      metadata: { ...details, action },
    });
    if (error) console.error("[ACCOUNT_ACTIVITY]", action, error.message);
  } catch (error) {
    console.error("[ACCOUNT_ACTIVITY]", action, error);
  }
}
