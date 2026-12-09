import { NextResponse } from "next/server";

import { adminErrorResponse, requireAdminApi } from "@/lib/admin";
import { TUTOR_MODEL } from "@/lib/gemini";
import { getPlatformSettings } from "@/lib/platform-settings";

export const dynamic = "force-dynamic";

/*
 * Live status of everything the app depends on.
 *
 * Secrets are only ever reported as set / not set; no value, prefix or
 * length leaves the server. Every check has its own timeout and can't
 * take the others down with it.
 */

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

/** ok = working, warn = working with a problem, fail = broken, off = optional and not set up. */
type State = "ok" | "warn" | "fail" | "off";
type Check = { id: string; name: string; state: State; summary: string; detail?: string; latencyMs?: number; critical?: boolean };

const TIMEOUT_MS = 5000;
const SLOW_MS = 1500;

/** Tables the app reads or writes. A missing one means a migration wasn't run. */
const TABLES = [
  "profiles", "courses", "chapters", "lessons", "resources", "practice_questions", "user_progress", "course_enrollments",
  "certificates", "ai_conversations", "ai_messages", "quantum_lab_activity", "feedback", "community_questions",
  "community_reports", "practice_question_reports", "reports", "support_tickets", "support_messages",
  "admin_announcements", "admin_notification_jobs", "admin_audit_logs", "platform_settings", "app_errors",
  "organizations", "orders", "products", "masterclass_videos", "masterclass_comments", "lesson_editorial",
  "video_notes", "invite_codes", "push_tokens", "reminder_log",
] as const;

/** Storage buckets the app uploads to or serves from. */
const BUCKETS = ["avatars", "resources", "community-attachments", "feedback-screenshots"];

const isSet = (name: string) => !!process.env[name]?.trim();

function failureText(error: unknown) {
  if (error instanceof Error) return error.name === "TimeoutError" || error.name === "AbortError" ? `No answer within ${TIMEOUT_MS / 1000} s.` : error.message;
  if (error && typeof error === "object" && "message" in error) return String((error as { message: unknown }).message);
  return "Unknown error.";
}

async function timed<T>(run: (signal: AbortSignal) => PromiseLike<T>): Promise<{ value?: T; error?: unknown; ms: number }> {
  const started = performance.now();
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const value = await Promise.race([
      run(signal),
      new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
    ]);
    return { value, ms: Math.round(performance.now() - started) };
  } catch (error) {
    return { error, ms: Math.round(performance.now() - started) };
  }
}

async function checkDatabase(db: Db): Promise<Check> {
  const r = await timed((signal) => db.from("profiles").select("id").limit(1).abortSignal(signal));
  const error = r.error ?? r.value?.error;
  if (error) return { id: "database", name: "Database", state: "fail", critical: true, summary: "Queries are failing.", detail: failureText(error), latencyMs: r.ms };
  return {
    id: "database",
    name: "Database",
    state: r.ms > SLOW_MS ? "warn" : "ok",
    critical: true,
    summary: r.ms > SLOW_MS ? "Answering, but slowly." : "Answering queries.",
    latencyMs: r.ms,
  };
}

async function checkAuth(db: Db): Promise<Check> {
  const r = await timed(() => db.auth.admin.listUsers({ page: 1, perPage: 1 }));
  const error = r.error ?? r.value?.error;
  if (error) return { id: "auth", name: "Accounts (Supabase Auth)", state: "fail", critical: true, summary: "The accounts service isn't answering.", detail: failureText(error), latencyMs: r.ms };
  return { id: "auth", name: "Accounts (Supabase Auth)", state: r.ms > SLOW_MS ? "warn" : "ok", critical: true, summary: "Sign-in service reachable.", latencyMs: r.ms };
}

async function checkStorage(db: Db): Promise<Check> {
  const r = await timed(() => db.storage.listBuckets());
  const error = r.error ?? r.value?.error;
  if (error) return { id: "storage", name: "File storage", state: "fail", summary: "Buckets can't be listed.", detail: failureText(error), latencyMs: r.ms };
  const names = new Set((r.value?.data ?? []).map((b) => b.name));
  const missing = BUCKETS.filter((b) => !names.has(b));
  return missing.length
    ? { id: "storage", name: "File storage", state: "fail", summary: `Missing bucket${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}.`, detail: "Uploads to these will fail until the bucket is created in Supabase Storage.", latencyMs: r.ms }
    : { id: "storage", name: "File storage", state: "ok", summary: `All ${BUCKETS.length} buckets present.`, latencyMs: r.ms };
}

async function checkQuantum(): Promise<Check> {
  const base = (process.env.QUANTUM_API_URL || process.env.NEXT_PUBLIC_QUANTUM_API_URL || "").trim().replace(/\/+$/, "");
  const name = "Quantum simulator service";
  if (!base) return { id: "quantum", name, state: "fail", summary: "QUANTUM_API_URL isn't set.", detail: "Server simulators and code runs are off. The in-browser simulator still works." };
  const key = process.env.QUANTUM_API_KEY?.trim();
  const r = await timed((signal) => fetch(`${base}/health`, { headers: key ? { "x-api-key": key } : {}, cache: "no-store", signal }));
  if (r.error || !r.value) {
    const timedOut = r.error instanceof Error && (r.error.name === "TimeoutError" || r.error.name === "AbortError");
    return {
      id: "quantum",
      name,
      state: timedOut ? "warn" : "fail",
      summary: timedOut ? `No answer within ${TIMEOUT_MS / 1000} s.` : "Can't reach the service.",
      detail: timedOut ? "It may be asleep: free hosting wakes on the first request, which can take up to a minute. Check again shortly." : failureText(r.error),
      latencyMs: r.ms,
    };
  }
  if (!r.value.ok) return { id: "quantum", name, state: "fail", summary: `Health check answered ${r.value.status}.`, latencyMs: r.ms };
  const body = (await r.value.json().catch(() => null)) as { codeExecution?: unknown } | null;
  const mode = typeof body?.codeExecution === "string" ? body.codeExecution : null;
  const sandboxed = mode === "docker" || mode === "process";
  return {
    id: "quantum",
    name,
    state: mode === "unsandboxed" ? "warn" : r.ms > SLOW_MS * 2 ? "warn" : "ok",
    summary: r.ms > SLOW_MS * 2 ? "Healthy, but slow to answer." : "Healthy.",
    detail: mode
      ? sandboxed
        ? `Learner code runs in a ${mode} sandbox.`
        : mode === "unsandboxed"
          ? "Learner code runs WITHOUT a sandbox."
          : `Code execution: ${mode}.`
      : undefined,
    latencyMs: r.ms,
  };
}

function checkAi(): Check {
  return isSet("GEMINI_API_KEY")
    ? { id: "ai", name: "AI tutor (Gemini)", state: "ok", summary: `Key set · model ${TUTOR_MODEL}.`, detail: "Not called by this check, so no quota is used." }
    : { id: "ai", name: "AI tutor (Gemini)", state: "fail", summary: "GEMINI_API_KEY isn't set.", detail: "Every AI feature answers that AI isn't set up." };
}

/** Optional features: off is fine, half set up is a warning. */
function configChecks(): Check[] {
  const group = (id: string, name: string, vars: string[], offText: string): Check => {
    const set = vars.filter(isSet);
    if (set.length === vars.length) return { id, name, state: "ok", summary: "Configured." };
    if (set.length === 0) return { id, name, state: "off", summary: "Not configured.", detail: offText };
    return { id, name, state: "warn", summary: `Partly configured: ${vars.filter((v) => !isSet(v)).join(", ")} missing.`, detail: offText };
  };
  const flag = (id: string, name: string, variable: string): Check =>
    process.env[variable] === "true"
      ? { id, name, state: "ok", summary: "Turned on." }
      : { id, name, state: "off", summary: "Turned off.", detail: `Set ${variable}=true to show it.` };

  return [
    group("email", "Email", ["BREVO_API_KEY", "EMAIL_FROM"], "No emails are sent (reminders, receipts, notices)."),
    group("cron", "Reminder emails (cron)", ["CRON_SECRET"], "The scheduled reminder job refuses to run."),
    group("payments", "Payments (Razorpay)", ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], "Payments are switched off; nothing can be bought."),
    group("lti", "LMS grade passback (LTI)", ["LTI_PRIVATE_KEY"], "Grades can't be sent back to college LMSs."),
    flag("google", "Google sign-in", "NEXT_PUBLIC_GOOGLE_AUTH_ENABLED"),
    flag("sso", "College single sign-on (SAML)", "NEXT_PUBLIC_SSO_ENABLED"),
    isSet("NEXT_PUBLIC_SITE_URL")
      ? { id: "site", name: "Site address", state: "ok", summary: "Configured." }
      : { id: "site", name: "Site address", state: "warn", summary: "NEXT_PUBLIC_SITE_URL isn't set.", detail: "Links in emails and certificates use the built-in default address instead." },
  ];
}

async function checkSchema(db: Db) {
  return Promise.all(
    TABLES.map(async (table) => {
      // A GET, not a HEAD: a HEAD request on a missing table comes back
      // without an error, which would hide the very problem we look for.
      const r = await timed((signal) => db.from(table).select("*", { count: "estimated" }).limit(0).abortSignal(signal));
      const error = r.error ?? r.value?.error;
      if (error) {
        const code = error && typeof error === "object" && "code" in error ? String((error as { code: unknown }).code) : "";
        return {
          table,
          ok: false,
          rows: null,
          problem: code === "PGRST205" || code === "42P01" ? "Table not found. Its migration hasn't been run." : failureText(error),
        };
      }
      return { table, ok: true, rows: r.value?.count ?? null, problem: null };
    }),
  );
}

async function errorCounts(db: Db) {
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [recent, open] = await Promise.all([
    db.from("app_errors").select("id", { count: "exact" }).gte("last_seen", dayAgo).limit(0),
    db.from("app_errors").select("id", { count: "exact" }).is("resolved_at", null).limit(0),
  ]);
  return {
    last24h: recent.error ? null : recent.count ?? null,
    unresolved: open.error ? null : open.count ?? null,
  };
}

export async function GET() {
  try {
    const { adminSupabase: db } = await requireAdminApi();
    const started = performance.now();

    const [database, auth, storage, quantum, schema, errors, settings] = await Promise.all([
      checkDatabase(db),
      checkAuth(db),
      checkStorage(db),
      checkQuantum(),
      checkSchema(db),
      errorCounts(db).catch(() => ({ last24h: null, unresolved: null })),
      getPlatformSettings().catch(() => null),
    ]);

    const missing = schema.filter((t) => !t.ok);
    const schemaCheck: Check = missing.length
      ? {
          id: "schema",
          name: "Database tables",
          state: "fail",
          summary: `${missing.length} of ${TABLES.length} tables can't be read: ${missing.map((t) => t.table).join(", ")}.`,
          detail: "Run the matching migration in the Supabase SQL editor.",
        }
      : { id: "schema", name: "Database tables", state: "ok", summary: `All ${TABLES.length} tables the app uses are there.` };

    const services: Check[] = [database, auth, storage, schemaCheck, quantum, checkAi()];
    if (settings?.maintenanceMode) {
      services.push({ id: "maintenance", name: "Maintenance mode", state: "warn", summary: "On: learners can read but not save.", detail: "Turn it off in Settings when you're done." });
    }
    const config = configChecks();

    const all = [...services, ...config];
    const overall = all.some((c) => c.critical && c.state === "fail")
      ? "down"
      : all.some((c) => c.state === "fail" || c.state === "warn")
        ? "degraded"
        : "ok";

    return NextResponse.json(
      {
        checkedAt: new Date().toISOString(),
        durationMs: Math.round(performance.now() - started),
        overall,
        services,
        config,
        schema,
        errors,
        environment: {
          nodeEnv: process.env.NODE_ENV ?? null,
          deployment: process.env.VERCEL_ENV ?? null,
          region: process.env.VERCEL_REGION ?? null,
          commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return adminErrorResponse(error, "Unable to run the health checks.", "[ADMIN_SYSTEM_HEALTH]");
  }
}
