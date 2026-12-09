import { notFound } from "next/navigation";

import { requireAdmin } from "@/lib/admin";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { displayName } from "@/components/admin/users/types";
import { UserDetailView, type AuditEntry, type UserDetailData } from "@/components/admin/users/UserDetailView";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isBanned(until: string | null | undefined) {
  return !!until && Date.parse(until) > Date.now();
}

type Db = ReturnType<typeof createSupabaseAdminClient>;
type Row = Record<string, unknown>;

/** Row count for one user, or null if the table couldn't be read. */
async function countFor(db: Db, table: string, id: string, extra?: (q: any) => any): Promise<number | null> {  // eslint-disable-line @typescript-eslint/no-explicit-any
  let query = db.from(table).select("*", { count: "exact", head: true }).eq("user_id", id);
  if (extra) query = extra(query);
  const { count, error } = await query;
  if (error) {
    console.warn("[ADMIN_USER_DETAIL] count failed:", table, error.message);
    return null;
  }
  return count ?? 0;
}

/** Latest rows for one user; an unreadable table shows as empty. */
async function latest<T = Row>(db: Db, table: string, columns: string, id: string, limit: number, order = "created_at"): Promise<T[]> {
  const { data, error } = await db
    .from(table)
    .select(columns)
    .eq("user_id", id)
    .order(order, { ascending: false })
    .limit(limit);
  if (error) {
    console.warn("[ADMIN_USER_DETAIL] list failed:", table, error.message);
    return [];
  }
  return (data ?? []) as T[];
}

async function auditEntries(db: Db, filter: (q: any) => any): Promise<Row[]> {  // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data, error } = await filter(
    db.from("admin_audit_logs").select("id, admin_user_id, action, previous_data, new_data, metadata, created_at"),
  )
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) {
    console.warn("[ADMIN_USER_DETAIL] audit failed:", error.message);
    return [];
  }
  return (data ?? []) as Row[];
}

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Service role AFTER requireAdmin(): the admin's own session can't read
  // other users' rows under RLS.
  const db = createSupabaseAdminClient();

  const [profileResult, authResult] = await Promise.all([
    db.from("profiles").select("*").eq("id", id).maybeSingle(),
    db.auth.admin.getUserById(id),
  ]);
  if (profileResult.error) throw profileResult.error;
  const profile = profileResult.data as Row | null;
  if (!profile) notFound();

  const authUser = authResult.data?.user ?? null;
  const role = String(profile.role ?? "student");

  const [
    factorsResult,
    adminCount,
    enrollments,
    completedRows,
    certificates,
    tickets,
    feedback,
    questions,
    orders,
    memberships,
    securityEvents,
    streakResult,
    auditAbout,
    auditBy,
    counts,
  ] = await Promise.all([
    db.auth.admin.mfa.listFactors({ userId: id }),
    role === "admin"
      ? db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin")
      : Promise.resolve({ count: null, error: null }),
    latest<{ course_id: string; enrolled_at: string | null }>(db, "course_enrollments", "course_id, enrolled_at", id, 200, "enrolled_at"),
    db
      .from("user_progress")
      .select("course_id, lesson_id")
      .eq("user_id", id)
      .eq("completed", true)
      .limit(5000)
      .then(({ data, error }) => {
        if (error) console.warn("[ADMIN_USER_DETAIL] progress failed:", error.message);
        return (data ?? []) as { course_id: string | null; lesson_id: string | null }[];
      }),
    latest(db, "certificates", "id, title, status, issued_at, certificate_number", id, 10),
    latest(db, "support_tickets", "id, subject, status, category, created_at", id, 5),
    latest(db, "feedback", "id, feedback_type, description, status, created_at", id, 5),
    latest(db, "community_questions", "id, title, status, created_at", id, 5),
    latest(db, "orders", "id, title, amount_paise, status, paid_at, created_at", id, 5),
    latest<{ organization_id: string; role: string; joined_at: string | null }>(db, "organization_members", "organization_id, role, joined_at", id, 20, "joined_at"),
    latest(db, "security_events", "id, event_type, ip_address, user_agent, created_at", id, 15),
    db.from("learning_streaks").select("current_streak, longest_streak, last_activity_date").eq("user_id", id).maybeSingle(),
    auditEntries(db, (q) => q.in("resource_type", ["user", "users"]).eq("resource_id", id)),
    role === "admin" ? auditEntries(db, (q) => q.eq("admin_user_id", id)) : Promise.resolve(null),
    Promise.all([
      countFor(db, "course_enrollments", id),
      countFor(db, "certificates", id),
      countFor(db, "practice_sessions", id),
      countFor(db, "practice_results", id),
      countFor(db, "quantum_lab_activity", id),
      countFor(db, "ai_conversations", id),
      countFor(db, "ai_messages", id),
      countFor(db, "feedback", id),
      countFor(db, "community_questions", id),
      countFor(db, "support_tickets", id),
      countFor(db, "orders", id),
    ]),
  ]);

  // Courses: enrolled ones plus any with progress but no enrollment row.
  const completedByCourse = new Map<string, Set<string>>();
  const allCompleted = new Set<string>();
  for (const row of completedRows) {
    if (!row.lesson_id) continue;
    allCompleted.add(row.lesson_id);
    if (!row.course_id) continue;
    if (!completedByCourse.has(row.course_id)) completedByCourse.set(row.course_id, new Set());
    completedByCourse.get(row.course_id)!.add(row.lesson_id);
  }
  const enrolledAt = new Map(enrollments.map((e) => [e.course_id, e.enrolled_at]));
  const courseIds = [...new Set([...enrolledAt.keys(), ...completedByCourse.keys()])];

  const orgIds = memberships.map((m) => m.organization_id);
  const adminIds = [
    ...new Set(
      [...auditAbout, ...(auditBy ?? [])].map((a) => a.admin_user_id).filter((x): x is string => typeof x === "string"),
    ),
  ];

  const [courseRows, lessonRows, orgRows, adminRows] = await Promise.all([
    courseIds.length ? db.from("courses").select("id, title").in("id", courseIds) : Promise.resolve({ data: [] }),
    courseIds.length
      ? db.from("lessons").select("course_id").in("course_id", courseIds).eq("is_published", true).limit(10000)
      : Promise.resolve({ data: [] }),
    orgIds.length ? db.from("organizations").select("id, name").in("id", orgIds) : Promise.resolve({ data: [] }),
    adminIds.length ? db.from("profiles").select("id, full_name, username").in("id", adminIds) : Promise.resolve({ data: [] }),
  ]);

  const courseTitle = new Map(((courseRows.data ?? []) as { id: string; title: string }[]).map((c) => [c.id, c.title]));
  const lessonTotals = new Map<string, number>();
  for (const l of (lessonRows.data ?? []) as { course_id: string }[]) {
    lessonTotals.set(l.course_id, (lessonTotals.get(l.course_id) ?? 0) + 1);
  }
  const orgName = new Map(((orgRows.data ?? []) as { id: string; name: string }[]).map((o) => [o.id, o.name]));
  const adminName = new Map(
    ((adminRows.data ?? []) as { id: string; full_name: string | null; username: string | null }[]).map((a) => [a.id, displayName(a)]),
  );

  const toAudit = (rows: Row[]): AuditEntry[] =>
    rows.map((a) => ({
      id: String(a.id),
      action: String(a.action),
      created_at: String(a.created_at),
      admin_id: (a.admin_user_id as string | null) ?? null,
      admin_name: a.admin_user_id ? (a.admin_user_id === admin.id ? "you" : adminName.get(a.admin_user_id as string) ?? null) : null,
      previous_data: a.previous_data ?? null,
      new_data: a.new_data ?? null,
      metadata: (a.metadata as Record<string, unknown> | null) ?? null,
    }));

  const verifiedFactors = factorsResult.error
    ? null
    : (factorsResult.data?.factors ?? []).filter((f) => f.status === "verified").length;

  const [enrollmentCount, certificateCount, practiceSessions, practiceResults, labRuns, aiConversations, aiMessages, feedbackCount, questionCount, ticketCount, orderCount] = counts;
  const streak = streakResult.data as { current_streak: number | null; longest_streak: number | null; last_activity_date: string | null } | null;
  const bannedUntil = authUser?.banned_until;

  const data: UserDetailData = {
    id,
    name: displayName({ full_name: profile.full_name as string | null, username: profile.username as string | null, email: authUser?.email ?? null }),
    email: authUser?.email ?? null,
    role,
    profile,
    createdAt: (profile.created_at as string | null) ?? authUser?.created_at ?? null,
    lastSignInAt: authUser?.last_sign_in_at ?? null,
    emailConfirmedAt: authUser?.email_confirmed_at ?? authUser?.confirmed_at ?? null,
    suspended: isBanned(bannedUntil),
    providers: Array.isArray(authUser?.app_metadata?.providers) ? (authUser.app_metadata.providers as string[]) : authUser?.app_metadata?.provider ? [String(authUser.app_metadata.provider)] : [],
    twoFactor: verifiedFactors === null ? null : { enrolled: verifiedFactors > 0, count: verifiedFactors },
    isSelf: id === admin.id,
    isOnlyAdmin: role === "admin" && (adminCount.count ?? 0) <= 1,
    counts: {
      enrollments: enrollmentCount,
      lessonsCompleted: allCompleted.size,
      certificates: certificateCount,
      practiceSessions,
      practiceResults,
      labRuns,
      aiConversations,
      aiMessages,
      feedback: feedbackCount,
      questions: questionCount,
      tickets: ticketCount,
      orders: orderCount,
    },
    streak: streak
      ? { current: streak.current_streak ?? 0, longest: streak.longest_streak ?? 0, lastActivity: streak.last_activity_date }
      : null,
    courses: courseIds
      .map((courseId) => ({
        courseId,
        title: courseTitle.get(courseId) ?? "Deleted course",
        enrolledAt: enrolledAt.get(courseId) ?? null,
        completed: completedByCourse.get(courseId)?.size ?? 0,
        total: lessonTotals.get(courseId) ?? null,
      }))
      .sort((a, b) => (b.enrolledAt ?? "").localeCompare(a.enrolledAt ?? "")),
    certificates: certificates as UserDetailData["certificates"],
    tickets: tickets as UserDetailData["tickets"],
    feedback: feedback as UserDetailData["feedback"],
    questions: questions as UserDetailData["questions"],
    orders: orders as UserDetailData["orders"],
    organizations: memberships.map((m) => ({
      id: m.organization_id,
      name: orgName.get(m.organization_id) ?? "Unknown college",
      role: m.role,
      joined_at: m.joined_at,
    })),
    securityEvents: (securityEvents as UserDetailData["securityEvents"]).map((e) => ({
      ...e,
      ip_address: e.ip_address ? String(e.ip_address) : null,
    })),
    auditAbout: toAudit(auditAbout),
    auditBy: auditBy ? toAudit(auditBy) : null,
  };

  return <UserDetailView data={data} />;
}
