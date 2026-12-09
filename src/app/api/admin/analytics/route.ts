import { NextResponse, type NextRequest } from "next/server";

import { adminErrorResponse, requireAdminApi } from "@/lib/admin";

export const dynamic = "force-dynamic";

/*
 * Platform analytics built from the tables the app really writes to.
 *
 * The old version read `platform_events`, which nothing in the app
 * writes, so the page was always empty. Every number here is counted
 * from source rows: sign-ups, lesson progress, AI messages, lab runs,
 * practice sessions, enrollments, certificates and paid orders.
 *
 * Each source loads on its own. If one table can't be read, its numbers
 * come back as null and a warning names it; the rest still show.
 */

type Page = { data: unknown[] | null; error: { message: string; code?: string } | null };

const DAY = 86_400_000;
// Days are cut at midnight India time: the audience and prices are Indian.
const IST_OFFSET = 330 * 60_000;
const PAGE_SIZE = 1000;
// PostgREST returns at most 1000 rows a request, so sources are paged.
// The cap keeps one request bounded; hitting it adds a warning.
const MAX_ROWS = 50_000;
const ALLOWED_DAYS = [7, 30, 90] as const;
const ROLES = ["student", "tutor", "researcher", "admin"] as const;

async function pageAll<T>(build: (from: number, to: number) => PromiseLike<Page>): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

function dayKey(time: number) {
  return new Date(time + IST_OFFSET).toISOString().slice(0, 10);
}

function ms(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

type Pair = { current: number | null; previous: number | null };
const zero = (): Pair => ({ current: 0, previous: 0 });
const unknown = (): Pair => ({ current: null, previous: null });

type DailyKey = "signups" | "active" | "lessons" | "enrollments" | "aiQuestions" | "labRuns";

type ProgressRow = { user_id: string | null; course_id: string | null; completed: boolean | null; completed_at: string | null; last_accessed_at: string | null; updated_at: string | null };
type MessageRow = { user_id: string | null; role: string | null; tokens_used: number | null; created_at: string };
type UserTimeRow = { user_id: string | null; created_at: string };
type PracticeRow = { user_id: string | null; created_at: string; completed_at: string | null };
type EnrollmentRow = { user_id: string; course_id: string; enrolled_at: string };
type CertificateRow = { id: string; issued_at: string | null };
type OrderRow = { id: string; amount_paise: number | null; paid_at: string | null };
type CourseStat = { course_id: string; title: string | null; is_published: boolean | null; enrolled: number | null; completed: number | null; active: number | null };

export async function GET(request: NextRequest) {
  try {
    const { adminSupabase: db } = await requireAdminApi();

    const requested = Number(request.nextUrl.searchParams.get("days"));
    const days = (ALLOWED_DAYS as readonly number[]).includes(requested) ? requested : 30;

    // Current period: the last `days` India-time days, today included.
    // Previous period: the `days` days just before it.
    const now = Date.now();
    const todayStart = Math.floor((now + IST_OFFSET) / DAY) * DAY - IST_OFFSET;
    const currentStart = todayStart - (days - 1) * DAY;
    const previousStart = currentStart - days * DAY;
    const since = new Date(previousStart).toISOString();

    const period = (time: number | null): "current" | "previous" | null =>
      time === null ? null : time >= currentStart ? "current" : time >= previousStart ? "previous" : null;

    const warnings: string[] = [];
    const note = (label: string, result: PromiseSettledResult<{ truncated: boolean }>) => {
      if (result.status === "rejected") {
        console.error(`[ADMIN_ANALYTICS] ${label}`, result.reason);
        warnings.push(`${label} couldn't be loaded, so those numbers show as —.`);
      } else if (result.value.truncated) {
        warnings.push(`${label}: only the first ${MAX_ROWS.toLocaleString("en-IN")} rows were counted.`);
      }
    };

    const [signups, progress, messages, lab, practice, enrollments, certificates, orders] = await Promise.allSettled([
      pageAll<{ id: string; created_at: string }>((from, to) =>
        db.from("profiles").select("id, created_at").gte("created_at", since).order("created_at").order("id").range(from, to)),
      pageAll<ProgressRow>((from, to) =>
        db
          .from("user_progress")
          .select("user_id, course_id, completed, completed_at, last_accessed_at, updated_at")
          .or(`last_accessed_at.gte.${since},updated_at.gte.${since},completed_at.gte.${since}`)
          .order("id")
          .range(from, to)),
      pageAll<MessageRow>((from, to) =>
        db.from("ai_messages").select("user_id, role, tokens_used, created_at").gte("created_at", since).order("created_at").order("id").range(from, to)),
      pageAll<UserTimeRow>((from, to) =>
        db.from("quantum_lab_activity").select("user_id, created_at").gte("created_at", since).order("created_at").order("id").range(from, to)),
      pageAll<PracticeRow>((from, to) =>
        db.from("practice_sessions").select("user_id, created_at, completed_at").gte("created_at", since).order("created_at").order("id").range(from, to)),
      pageAll<EnrollmentRow>((from, to) =>
        db
          .from("course_enrollments")
          .select("user_id, course_id, enrolled_at")
          .gte("enrolled_at", since)
          .order("enrolled_at")
          .order("user_id")
          .order("course_id")
          .range(from, to)),
      pageAll<CertificateRow>((from, to) =>
        db.from("certificates").select("id, issued_at").gte("issued_at", since).order("issued_at").order("id").range(from, to)),
      pageAll<OrderRow>((from, to) =>
        db.from("orders").select("id, amount_paise, paid_at").eq("status", "paid").gte("paid_at", since).order("paid_at").order("id").range(from, to)),
    ]);

    note("Sign-ups", signups);
    note("Lesson progress", progress);
    note("AI tutor messages", messages);
    note("Quantum Lab runs", lab);
    note("Practice sessions", practice);
    note("Enrollments", enrollments);
    note("Certificates", certificates);
    note("Orders", orders);

    // ---------- daily buckets ----------
    const dayKeys: string[] = [];
    for (let t = currentStart; t <= todayStart; t += DAY) dayKeys.push(dayKey(t));
    const daily = new Map(dayKeys.map((date) => [date, { signups: 0, lessons: 0, enrollments: 0, aiQuestions: 0, labRuns: 0, activeUsers: new Set<string>() }]));
    const bump = (time: number | null, key: Exclude<DailyKey, "active">) => {
      if (time === null || time < currentStart) return;
      const entry = daily.get(dayKey(time));
      if (entry) entry[key] += 1;
    };

    // Active learners = anyone who studied, asked the tutor, ran a circuit or practised.
    const activeCurrent = new Set<string>();
    const activePrevious = new Set<string>();
    const markActive = (userId: string | null, time: number | null) => {
      const p = period(time);
      if (!userId || !p) return;
      (p === "current" ? activeCurrent : activePrevious).add(userId);
      if (p === "current" && time !== null) daily.get(dayKey(time))?.activeUsers.add(userId);
    };
    let activityFailed = false;

    const count = (pair: Pair, time: number | null) => {
      const p = period(time);
      if (p) pair[p] = (pair[p] ?? 0) + 1;
    };

    const metrics = {
      signups: zero(),
      activeLearners: zero(),
      lessonsCompleted: zero(),
      enrollments: zero(),
      certificates: zero(),
      aiQuestions: zero(),
      aiReplies: zero(),
      aiTokens: zero(),
      labRuns: zero(),
      practiceSessions: zero(),
      practiceCompleted: zero(),
      paidOrders: zero(),
      revenuePaise: zero(),
    };

    const lessonsByCourse = new Map<string, number>();
    const enrollmentsByCourse = new Map<string, number>();

    if (signups.status === "fulfilled") {
      for (const row of signups.value.rows) {
        const t = ms(row.created_at);
        count(metrics.signups, t);
        bump(t, "signups");
      }
    } else metrics.signups = unknown();

    if (progress.status === "fulfilled") {
      for (const row of progress.value.rows) {
        for (const t of new Set([ms(row.last_accessed_at), ms(row.updated_at), ms(row.completed_at)])) markActive(row.user_id, t);
        if (row.completed) {
          const t = ms(row.completed_at);
          count(metrics.lessonsCompleted, t);
          bump(t, "lessons");
          if (row.course_id && period(t) === "current") lessonsByCourse.set(row.course_id, (lessonsByCourse.get(row.course_id) ?? 0) + 1);
        }
      }
    } else {
      metrics.lessonsCompleted = unknown();
      activityFailed = true;
    }

    if (messages.status === "fulfilled") {
      for (const row of messages.value.rows) {
        const t = ms(row.created_at);
        if (row.role === "user") {
          count(metrics.aiQuestions, t);
          bump(t, "aiQuestions");
          markActive(row.user_id, t);
        } else if (row.role === "assistant") {
          count(metrics.aiReplies, t);
        }
        const p = period(t);
        if (p && row.tokens_used) metrics.aiTokens[p] = (metrics.aiTokens[p] ?? 0) + row.tokens_used;
      }
    } else {
      metrics.aiQuestions = unknown();
      metrics.aiReplies = unknown();
      metrics.aiTokens = unknown();
      activityFailed = true;
    }

    if (lab.status === "fulfilled") {
      for (const row of lab.value.rows) {
        const t = ms(row.created_at);
        count(metrics.labRuns, t);
        bump(t, "labRuns");
        markActive(row.user_id, t);
      }
    } else {
      metrics.labRuns = unknown();
      activityFailed = true;
    }

    if (practice.status === "fulfilled") {
      for (const row of practice.value.rows) {
        const t = ms(row.created_at);
        count(metrics.practiceSessions, t);
        markActive(row.user_id, t);
        if (row.completed_at) count(metrics.practiceCompleted, t);
      }
    } else {
      metrics.practiceSessions = unknown();
      metrics.practiceCompleted = unknown();
      activityFailed = true;
    }

    if (enrollments.status === "fulfilled") {
      for (const row of enrollments.value.rows) {
        const t = ms(row.enrolled_at);
        count(metrics.enrollments, t);
        bump(t, "enrollments");
        if (period(t) === "current") enrollmentsByCourse.set(row.course_id, (enrollmentsByCourse.get(row.course_id) ?? 0) + 1);
      }
    } else metrics.enrollments = unknown();

    if (certificates.status === "fulfilled") {
      for (const row of certificates.value.rows) count(metrics.certificates, ms(row.issued_at));
    } else metrics.certificates = unknown();

    if (orders.status === "fulfilled") {
      for (const row of orders.value.rows) {
        const t = ms(row.paid_at);
        const p = period(t);
        if (!p) continue;
        metrics.paidOrders[p] = (metrics.paidOrders[p] ?? 0) + 1;
        metrics.revenuePaise[p] = (metrics.revenuePaise[p] ?? 0) + (row.amount_paise ?? 0);
      }
    } else {
      metrics.paidOrders = unknown();
      metrics.revenuePaise = unknown();
    }

    // A learner count missing one source would read lower than the truth.
    metrics.activeLearners = activityFailed
      ? unknown()
      : { current: activeCurrent.size, previous: activePrevious.size };

    const dailyRows = dayKeys.map((date) => {
      const d = daily.get(date)!;
      return {
        date,
        signups: signups.status === "fulfilled" ? d.signups : null,
        active: activityFailed ? null : d.activeUsers.size,
        lessons: progress.status === "fulfilled" ? d.lessons : null,
        enrollments: enrollments.status === "fulfilled" ? d.enrollments : null,
        aiQuestions: messages.status === "fulfilled" ? d.aiQuestions : null,
        labRuns: lab.status === "fulfilled" ? d.labRuns : null,
      };
    });

    // ---------- courses + roles (all-time context) ----------
    const head = { count: "exact" as const, head: true };
    const [courseStats, courseList, totalUsers, ...roleCounts] = await Promise.all([
      db.rpc("course_enrollment_stats"),
      db.from("courses").select("id, title, is_published"),
      db.from("profiles").select("id", head),
      ...ROLES.map((role) => db.from("profiles").select("id", head).eq("role", role)),
    ]);

    const stats = new Map<string, CourseStat>();
    if (courseStats.error) {
      console.error("[ADMIN_ANALYTICS] course_enrollment_stats", courseStats.error);
      warnings.push("All-time course totals couldn't be loaded.");
    } else {
      for (const row of (courseStats.data ?? []) as CourseStat[]) stats.set(row.course_id, row);
    }
    if (courseList.error) console.error("[ADMIN_ANALYTICS] courses", courseList.error);

    const courseIds = new Set<string>([
      ...((courseList.data ?? []) as { id: string }[]).map((c) => c.id),
      ...stats.keys(),
      ...enrollmentsByCourse.keys(),
      ...lessonsByCourse.keys(),
    ]);
    const titles = new Map(((courseList.data ?? []) as { id: string; title: string | null; is_published: boolean | null }[]).map((c) => [c.id, c]));

    const courses = [...courseIds]
      .map((id) => {
        const s = stats.get(id);
        const c = titles.get(id);
        return {
          id,
          title: c?.title ?? s?.title ?? "Unknown course",
          isPublished: c?.is_published ?? s?.is_published ?? null,
          periodEnrollments: enrollments.status === "fulfilled" ? enrollmentsByCourse.get(id) ?? 0 : null,
          periodLessons: progress.status === "fulfilled" ? lessonsByCourse.get(id) ?? 0 : null,
          totalEnrolled: s ? Number(s.enrolled ?? 0) : null,
          totalCompleted: s ? Number(s.completed ?? 0) : null,
        };
      })
      .sort(
        (a, b) =>
          (b.periodEnrollments ?? 0) - (a.periodEnrollments ?? 0) ||
          (b.periodLessons ?? 0) - (a.periodLessons ?? 0) ||
          (b.totalEnrolled ?? 0) - (a.totalEnrolled ?? 0) ||
          a.title.localeCompare(b.title),
      );

    // Head counts on a table that doesn't exist come back with no error
    // and a null count, so null is treated as "unknown", never as 0.
    const total = totalUsers.error ? null : totalUsers.count;
    const roles: { role: string; count: number | null }[] = ROLES.map((role, i) => ({
      role,
      count: roleCounts[i].error ? null : roleCounts[i].count,
    }));
    const known = roles.reduce((sum, r) => sum + (r.count ?? 0), 0);
    if (total !== null && roles.every((r) => r.count !== null) && total > known) roles.push({ role: "other", count: total - known });

    return NextResponse.json(
      {
        range: {
          days,
          start: new Date(currentStart).toISOString(),
          end: new Date(now).toISOString(),
          previousStart: new Date(previousStart).toISOString(),
          timezone: "Asia/Kolkata",
        },
        metrics,
        daily: dailyRows,
        courses,
        roles,
        totalUsers: total,
        warnings,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return adminErrorResponse(error, "Unable to load analytics.", "[ADMIN_ANALYTICS]");
  }
}
