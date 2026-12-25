import { NextResponse } from "next/server";

import { adminErrorResponse, requireAdminApi } from "@/lib/admin";
import { getPlatformSettings, SETTING_INFO, SETTING_KEYS } from "@/lib/platform-settings";

export const dynamic = "force-dynamic";

/*
 * Data for the admin dashboard (/admin).
 *
 * Every number is loaded on its own and comes back as null when its
 * query fails, so one broken table shows "—" on one tile instead of
 * breaking the page. Head counts on a missing table return no error and
 * a null count; null is kept as "unknown", never turned into 0.
 */

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];
type CountQuery = PromiseLike<{ count: number | null; error: unknown }>;
type Page = { data: unknown[] | null; error: unknown };

const DAY = 86_400_000;
const PAGE_SIZE = 1000;
const MAX_ROWS = 20_000;

async function countOf(query: CountQuery, label: string): Promise<number | null> {
  try {
    const { count, error } = await query;
    if (error) {
      console.error(`[ADMIN_OVERVIEW] ${label}`, error);
      return null;
    }
    return count ?? null;
  } catch (error) {
    console.error(`[ADMIN_OVERVIEW] ${label}`, error);
    return null;
  }
}

async function pageAll<T>(build: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Distinct learners who studied, asked the tutor, ran the lab or practised since `since`. */
async function activeLearners(db: Db, since: string): Promise<number | null> {
  try {
    const sources = await Promise.all([
      pageAll<{ user_id: string | null }>((f, t) =>
        db.from("user_progress").select("user_id").or(`last_accessed_at.gte.${since},updated_at.gte.${since},completed_at.gte.${since}`).order("id").range(f, t)),
      pageAll<{ user_id: string | null }>((f, t) =>
        db.from("ai_messages").select("user_id").eq("role", "user").gte("created_at", since).order("id").range(f, t)),
      pageAll<{ user_id: string | null }>((f, t) =>
        db.from("quantum_lab_activity").select("user_id").gte("created_at", since).order("id").range(f, t)),
      pageAll<{ user_id: string | null }>((f, t) =>
        db.from("practice_sessions").select("user_id").gte("created_at", since).order("id").range(f, t)),
    ]);
    const users = new Set<string>();
    for (const rows of sources) for (const row of rows) if (row.user_id) users.add(row.user_id);
    return users.size;
  } catch (error) {
    console.error("[ADMIN_OVERVIEW] active learners", error);
    return null;
  }
}

async function revenue(db: Db, since: string): Promise<{ orders: number | null; paise: number | null }> {
  try {
    const rows = await pageAll<{ amount_paise: number | null }>((f, t) =>
      db.from("orders").select("amount_paise").eq("status", "paid").gte("paid_at", since).order("id").range(f, t));
    return { orders: rows.length, paise: rows.reduce((sum, r) => sum + (r.amount_paise ?? 0), 0) };
  } catch (error) {
    console.error("[ADMIN_OVERVIEW] revenue", error);
    return { orders: null, paise: null };
  }
}

type ProfileRow = { id: string; full_name: string | null; username: string | null; role: string | null; created_at: string | null };
type AuditRow = { id: string; admin_user_id: string | null; action: string; resource_type: string; resource_id: string | null; created_at: string };

async function recentSignups(db: Db) {
  try {
    const { data, error } = await db.from("profiles").select("id, full_name, username, role, created_at").order("created_at", { ascending: false }).limit(6);
    if (error) throw error;
    const rows = (data ?? []) as ProfileRow[];
    // Emails live in Supabase Auth, not in profiles.
    const emails = await Promise.all(
      rows.map(async (row) => {
        try {
          const { data: auth } = await db.auth.admin.getUserById(row.id);
          return auth?.user?.email ?? null;
        } catch {
          return null;
        }
      }),
    );
    return rows.map((row, i) => ({
      id: row.id,
      name: row.full_name?.trim() || row.username?.trim() || null,
      email: emails[i],
      role: row.role,
      created_at: row.created_at,
    }));
  } catch (error) {
    console.error("[ADMIN_OVERVIEW] recent sign-ups", error);
    return null;
  }
}

async function recentAudit(db: Db) {
  try {
    const { data, error } = await db
      .from("admin_audit_logs")
      .select("id, admin_user_id, action, resource_type, resource_id, created_at")
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) throw error;
    const rows = (data ?? []) as AuditRow[];
    const ids = [...new Set(rows.map((r) => r.admin_user_id).filter((id): id is string => !!id))];
    const names = new Map<string, string | null>();
    if (ids.length) {
      const { data: people } = await db.from("profiles").select("id, full_name, username").in("id", ids);
      for (const p of (people ?? []) as ProfileRow[]) names.set(p.id, p.full_name?.trim() || p.username?.trim() || null);
    }
    return rows.map((row) => ({ ...row, admin_name: row.admin_user_id ? names.get(row.admin_user_id) ?? null : null }));
  } catch (error) {
    console.error("[ADMIN_OVERVIEW] recent admin activity", error);
    return null;
  }
}

export async function GET() {
  try {
    const { adminSupabase: db } = await requireAdminApi();
    const head = { count: "exact" as const, head: true };
    const now = Date.now();
    const weekAgo = new Date(now - 7 * DAY).toISOString();
    const twoWeeksAgo = new Date(now - 14 * DAY).toISOString();
    const monthAgo = new Date(now - 30 * DAY).toISOString();
    const dayAgo = new Date(now - DAY).toISOString();

    const [
      users,
      newUsers,
      newUsersBefore,
      courses,
      publishedCourses,
      lessons,
      publishedLessons,
      enrollments,
      newEnrollments,
      certificates,
      aiQuestions,
      labRuns,
      errors24h,
      active,
      paid,
      signups,
      audit,
      settings,
      ...attentionCounts
    ] = await Promise.all([
      countOf(db.from("profiles").select("id", head), "users"),
      countOf(db.from("profiles").select("id", head).gte("created_at", weekAgo), "new users"),
      countOf(db.from("profiles").select("id", head).gte("created_at", twoWeeksAgo).lt("created_at", weekAgo), "new users (week before)"),
      countOf(db.from("courses").select("id", head), "courses"),
      countOf(db.from("courses").select("id", head).eq("is_published", true), "published courses"),
      countOf(db.from("lessons").select("id", head), "lessons"),
      countOf(db.from("lessons").select("id", head).eq("is_published", true), "published lessons"),
      countOf(db.from("course_enrollments").select("user_id", head), "enrollments"),
      countOf(db.from("course_enrollments").select("user_id", head).gte("enrolled_at", weekAgo), "new enrollments"),
      countOf(db.from("certificates").select("id", head).eq("status", "issued"), "certificates"),
      countOf(db.from("ai_messages").select("id", head).eq("role", "user").gte("created_at", weekAgo), "AI questions"),
      countOf(db.from("quantum_lab_activity").select("id", head).gte("created_at", weekAgo), "lab runs"),
      countOf(db.from("app_errors").select("id", head).gte("last_seen", dayAgo), "errors in 24h"),
      activeLearners(db, weekAgo),
      revenue(db, monthAgo),
      recentSignups(db),
      recentAudit(db),
      getPlatformSettings().catch(() => null),
      countOf(db.from("feedback").select("id", head).eq("status", "open"), "open feedback"),
      countOf(db.from("support_tickets").select("id", head).eq("status", "open"), "open support tickets"),
      countOf(db.from("practice_question_reports").select("id", head).eq("status", "open"), "question reports"),
      countOf(db.from("community_reports").select("id", head).eq("status", "pending"), "community reports"),
      countOf(db.from("reports").select("id", head).eq("status", "open"), "content reports"),
      countOf(db.from("masterclass_comment_reports").select("comment_id", head), "comment reports"),
      countOf(db.from("app_errors").select("id", head).is("resolved_at", null), "unresolved errors"),
      countOf(db.from("role_requests").select("id", head).eq("status", "pending"), "role requests"),
    ]);

    const attentionDefs = [
      { key: "feedback", label: "Open feedback", description: "Bug reports and ideas from learners", href: "/admin/feedback" },
      { key: "support", label: "Open support tickets", description: "Learners waiting for a reply", href: "/admin/support" },
      { key: "questionReports", label: "Question reports", description: "Practice questions flagged as wrong", href: "/admin/question-reports" },
      { key: "communityReports", label: "Community reports", description: "Posts flagged by learners", href: "/admin/community-reports" },
      { key: "reports", label: "Content reports", description: "Reported lessons and content", href: "/admin/reports" },
      { key: "commentReports", label: "Reported lecture comments", description: "Masterclass comments flagged by learners", href: "/admin/masterclass" },
      { key: "errors", label: "Unresolved errors", description: "App errors not yet marked fixed", href: "/admin/errors" },
      { key: "roleRequests", label: "Role requests", description: "People asking to be a professor, teacher or researcher", href: "/admin/role-requests" },
    ];

    return NextResponse.json(
      {
        generatedAt: new Date(now).toISOString(),
        kpis: {
          users,
          newUsers,
          newUsersBefore,
          activeLearners: active,
          courses,
          publishedCourses,
          lessons,
          publishedLessons,
          enrollments,
          newEnrollments,
          certificates,
          aiQuestions,
          labRuns,
          paidOrders: paid.orders,
          revenuePaise: paid.paise,
          errors24h,
        },
        attention: attentionDefs.map((item, i) => ({ ...item, count: attentionCounts[i] })),
        recentSignups: signups,
        recentAudit: audit,
        settings: settings
          ? SETTING_KEYS.map((key) => ({
              key,
              label: SETTING_INFO[key].label,
              on: settings[key],
              // A switch is a problem when it sits in its "danger" position.
              warning: settings[key] === SETTING_INFO[key].dangerWhen,
            }))
          : null,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return adminErrorResponse(error, "Unable to load the dashboard.", "[ADMIN_OVERVIEW]");
  }
}
