import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";

import { getFinalTestForCourse } from "@/lib/assessment/assessmentService";
import { combineTopicProgress, linkRows, moduleProgressOf } from "@/lib/curriculum/topic-progress";
import { localDateKey } from "@/lib/local-date";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getLearningPreferences } from "@/lib/user-preferences";
import type {
  DashboardLabCircuit,
  DashboardNotification,
  DashboardSavedContent,
} from "@/types/personal-dashboard";

import {
  achievementsFor,
  activityFeed,
  activeDaysInLast,
  buildAlerts,
  buildEvents,
  buildRhythm,
  codingStats,
  compareWeeks,
  focusCourse,
  labRunCount,
  masteryOf,
  nextAchievement,
  practiceTrend,
  streakStatus,
  summariseCourses,
  topicScores,
  type AiRow,
  type AttemptRow,
  type CourseRow,
  type DueAssignment,
  type LabRow,
  type LessonRow,
  type PracticeRow,
  type ProgressRow,
  type QuizRow,
  type StreakRow,
  type UpcomingSession,
} from "./insights";

/*
 * Everything /dashboard shows, read in ONE round of parallel queries
 * (it used to be ~12 sequential ones plus an auth call per curriculum
 * module). A failed read is logged and treated as empty, so one missing
 * table hides one panel instead of breaking the page.
 */

type Result<T> = { data: T[] | null; error: { message: string } | null };

function rows<T>(result: Result<T>, label: string): T[] {
  if (result.error) console.error(`[DASHBOARD] ${label}:`, result.error.message);
  return result.data ?? [];
}

function count(result: { count: number | null; error: { message: string } | null }, label: string) {
  if (result.error) console.error(`[DASHBOARD] ${label}:`, result.error.message);
  return result.count ?? 0;
}

const HEAD = { count: "exact" as const, head: true };

export async function loadDashboard(supabase: SupabaseClient, user: User, timeZone: string) {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayKey = localDateKey(nowIso, timeZone) ?? nowIso.slice(0, 10);

  const [
    profile,
    preferences,
    courses,
    lessons,
    progress,
    streak,
    practice,
    ai,
    lab,
    quizzes,
    attempts,
    enrollments,
    certificates,
    modules,
    topics,
    topicProgress,
    lessonTopics,
    recommendation,
    flashcardsDue,
    flashcardsTotal,
    notifications,
    unread,
    saved,
    circuits,
    labChallenges,
    classes,
    leaderboard,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, username, bio, institute, branch, role, learning_level, quantum_experience, avatar_url")
      .eq("id", user.id)
      .maybeSingle(),
    getLearningPreferences(supabase, user.id),
    supabase.from("courses").select("id, slug, title, description, level").eq("is_published", true).order("created_at"),
    supabase
      .from("lessons")
      .select("id, course_id, title, slug, description, order_index, duration_minutes")
      .eq("is_published", true)
      .order("order_index"),
    supabase
      .from("user_progress")
      .select("lesson_id, progress, completed, completed_at, updated_at")
      .eq("user_id", user.id),
    supabase
      .from("learning_streaks")
      .select("current_streak, longest_streak, last_activity_date")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("practice_results")
      .select("id, lesson_slug, total_questions, percentage, completed_at")
      .eq("user_id", user.id)
      .order("completed_at", { ascending: false })
      .limit(500),
    supabase
      .from("ai_activity")
      .select("activity_type, topic, metadata, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("quantum_lab_activity")
      .select("activity_type, qubits, shots, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("lesson_quiz_results")
      .select("lesson_id, correct, total, best_correct, updated_at")
      .eq("user_id", user.id),
    supabase
      .from("assessment_attempts")
      .select("assessment_id, passed, submitted_at")
      .eq("user_id", user.id),
    supabase.from("course_enrollments").select("course_id").eq("user_id", user.id),
    supabase.from("certificates").select("course_id, kind, revoked_at").eq("user_id", user.id),
    supabase
      .from("curriculum_modules")
      .select("id, title, slug, weight")
      .eq("is_published", true)
      .order("module_number"),
    supabase
      .from("curriculum_topics")
      .select("id, module_id, title, description")
      .eq("is_published", true)
      .order("order_index"),
    supabase
      .from("curriculum_topic_progress")
      .select("topic_id, progress_percent")
      .eq("user_id", user.id),
    supabase.from("lesson_topics").select("lesson_id, topic_id"),
    supabase
      .from("curriculum_recommendations")
      .select("module_id, topic_id, reason")
      .eq("user_id", user.id)
      .eq("recommendation_type", "next_topic")
      .eq("is_completed", false)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("flashcards").select("id", HEAD).eq("user_id", user.id).lte("due_at", nowIso),
    supabase.from("flashcards").select("id", HEAD).eq("user_id", user.id),
    supabase
      .from("dashboard_notifications")
      .select("id, title, message, type, is_read, created_at, href")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("dashboard_notifications").select("id", HEAD).eq("user_id", user.id).eq("is_read", false),
    supabase
      .from("resource_saves")
      .select("id, created_at, resources ( id, title, description )")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("quantum_lab_circuits")
      .select("id, name, description, qubits, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(4),
    supabase
      .from("quantum_lab_challenge_progress")
      .select("challenge_id", HEAD)
      .eq("user_id", user.id)
      .not("completed_at", "is", null),
    loadClasses(user.id, nowIso),
    loadLeaderboard(user.id),
  ]);

  if (profile.error) console.error("[DASHBOARD] profile:", profile.error.message);
  if (streak.error) console.error("[DASHBOARD] streak:", streak.error.message);

  const courseRows = rows<CourseRow>(courses, "courses");
  const lessonRows = rows<LessonRow>(lessons, "lessons");
  const publishedIds = new Set(lessonRows.map((lesson) => lesson.id));
  // Rows for lessons that were unpublished later don't count anywhere
  // (they made "4 of 3 lessons" before).
  const progressRows = rows<ProgressRow>(progress, "progress").filter((row) => publishedIds.has(row.lesson_id));
  const practiceRows = rows<PracticeRow>(practice, "practice");
  const aiRows = rows<AiRow>(ai, "ai activity");
  const labRows = rows<LabRow>(lab, "lab activity");
  const quizRows = rows<QuizRow>(quizzes, "lesson quizzes").filter((row) => publishedIds.has(row.lesson_id));
  const attemptRows = rows<AttemptRow>(attempts, "assessment attempts");
  const certificateRows = rows<{ course_id: string | null; kind: string | null; revoked_at: string | null }>(
    certificates,
    "certificates",
  ).filter((row) => !row.revoked_at);

  // ---------------------------------------------------------- courses
  const courseList = summariseCourses({
    courses: courseRows,
    lessons: lessonRows,
    progress: progressRows,
    enrolledIds: new Set(rows<{ course_id: string }>(enrollments, "enrollments").map((row) => String(row.course_id))),
    attempts: attemptRows,
    certifiedCourseIds: new Set(
      certificateRows.filter((row) => (row.kind ?? "course") === "course" && row.course_id).map((row) => String(row.course_id)),
    ),
    finalTestFor: (slug) => {
      const test = getFinalTestForCourse(slug);
      return test ? { id: test.id, title: test.title } : undefined;
    },
  });
  const focus = focusCourse(courseList);
  const lessonsDone = courseList.reduce((sum, course) => sum + course.done, 0);
  const lessonsTotal = courseList.reduce((sum, course) => sum + course.total, 0);

  // ------------------------------------------------------- curriculum
  const topicRows = rows<{ id: string; module_id: string; title: string; description: string | null }>(topics, "topics");
  // Lessons and practice, by the one topic-progress rule (lib/curriculum/topic-progress).
  const topicProgressById = combineTopicProgress({
    topicIds: topicRows.map((topic) => topic.id),
    practice: rows<{ topic_id: string; progress_percent: number | null }>(topicProgress, "topic progress"),
    links: linkRows(lessonTopics, "DASHBOARD"),
    publishedLessonIds: publishedIds,
    completedLessonIds: new Set(progressRows.filter((row) => row.completed).map((row) => row.lesson_id)),
  });
  const moduleRows = rows<{ id: string; title: string; slug: string; weight: number | null }>(modules, "modules");
  const moduleProgress = new Map<string, number>();
  for (const mod of moduleRows) {
    const own = topicRows.filter((topic) => topic.module_id === mod.id);
    moduleProgress.set(mod.id, moduleProgressOf(own.map((topic) => topicProgressById.get(topic.id)!)));
  }
  const totalWeight = moduleRows.reduce((sum, mod) => sum + Number(mod.weight ?? 0), 0);
  const curriculumProgress =
    totalWeight > 0
      ? Math.round(
          moduleRows.reduce((sum, mod) => sum + (moduleProgress.get(mod.id) ?? 0) * Number(mod.weight ?? 0), 0) /
            totalWeight,
        )
      : 0;

  if (recommendation.error) console.error("[DASHBOARD] recommendation:", recommendation.error.message);
  const recommended = recommendation.data?.topic_id
    ? topicRows.find((topic) => topic.id === recommendation.data?.topic_id)
    : undefined;
  const recommendedModule = recommended ? moduleRows.find((mod) => mod.id === recommended.module_id) : undefined;

  // ------------------------------------------------------- activity
  const events = buildEvents({
    lessons: lessonRows,
    progress: progressRows,
    practice: practiceRows,
    quizzes: quizRows,
    ai: aiRows,
    lab: labRows,
  });
  const rhythm = buildRhythm(events, todayKey, timeZone, 52);
  const weeks = compareWeeks(events, practiceRows, progressRows, todayKey, timeZone);
  const activeDays30 = activeDaysInLast(events, 30, todayKey, timeZone);

  const trend = practiceTrend(practiceRows);
  const coding = codingStats(aiRows);
  const labRuns = labRunCount(labRows);
  const maxQubits = labRows.reduce((max, row) => Math.max(max, Number(row.qubits ?? 0) || 0), 0);
  const tutorUses = aiRows.filter((row) => row.activity_type === "tutor_message" || row.activity_type === "quantum_lab_tutor").length;
  const mastery = masteryOf({
    courses: courseList,
    practiceAverage: trend.average,
    codingPoints: coding.points,
    labRuns,
    activeDays30,
  });
  const scores = topicScores({ lessons: lessonRows, practice: practiceRows, quizzes: quizRows });
  const strong = scores.filter((topic) => topic.score >= 80).slice(0, 4);
  const review = [...scores].filter((topic) => topic.score < 60).sort((a, b) => a.score - b.score).slice(0, 4);

  const streakInfo = streakStatus((streak.data as StreakRow) ?? null, todayKey);
  const labChallengeCount = count(labChallenges, "lab challenges");
  const achievements = achievementsFor({
    lessonsDone,
    practiceAttempts: trend.attempts,
    bestPractice: trend.best,
    labRuns,
    labChallenges: labChallengeCount,
    tutorUses,
    codingSolved: coding.solved,
    longestStreak: streakInfo.longest,
    certificates: certificateRows.length,
  });

  // ---------------------------------------------------- personal
  const notificationList: DashboardNotification[] = rows<{
    id: string;
    title: string;
    message: string;
    type: DashboardNotification["type"];
    is_read: boolean;
    created_at: string;
    href: string | null;
  }>(notifications, "notifications").map((item) => ({
    id: item.id,
    title: item.title,
    message: item.message,
    type: item.type,
    read: item.is_read,
    createdAt: item.created_at,
    href: item.href,
  }));
  const unreadCount = count(unread, "unread notifications");
  const dueCards = count(flashcardsDue, "flashcards due");

  const savedList: DashboardSavedContent[] = rows<{
    id: string;
    created_at: string;
    resources: { id: string; title: string; description: string | null } | { id: string; title: string; description: string | null }[] | null;
  }>(saved, "saved resources").flatMap((item) => {
    const resource = Array.isArray(item.resources) ? item.resources[0] : item.resources;
    return resource
      ? [{ id: item.id, title: resource.title, description: resource.description ?? null, href: "/resources", type: "resource" as const, savedAt: item.created_at }]
      : [];
  });

  const circuitList: DashboardLabCircuit[] = rows<{
    id: string;
    name: string;
    description: string | null;
    qubits: number;
    updated_at: string;
  }>(circuits, "lab circuits").map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    qubits: item.qubits,
    updatedAt: item.updated_at,
  }));

  const assignments: DueAssignment[] = classes.assignments.map((task) => ({
    ...task,
    done:
      task.kind === "lesson"
        ? progressRows.some((row) => row.lesson_id === task.refId && row.completed)
        : task.kind === "lab"
          ? classes.solvedLabs.includes(task.id)
          : attemptRows.some((attempt) => attempt.assessment_id === task.refId && attempt.passed),
  }));

  const alerts = buildAlerts({
    now,
    todayKey,
    timeZone,
    streak: streakInfo,
    focus,
    courses: courseList,
    flashcardsDue: dueCards,
    sessions: classes.sessions,
    assignments,
    weakest: review[0] ?? null,
    unread: unreadCount,
    todayMinutes: rhythm.todayMinutes,
    dailyGoal: preferences.daily_goal_minutes,
  });

  return {
    timeZone,
    todayKey,
    profile: profile.data,
    preferences,
    courses: courseList,
    focus,
    lessonsDone,
    lessonsTotal,
    curriculum: {
      progress: curriculumProgress,
      recommended: recommended
        ? {
            topicId: recommended.id,
            moduleId: recommended.module_id,
            title: recommended.title,
            moduleTitle: recommendedModule?.title ?? null,
            moduleProgress: recommendedModule ? (moduleProgress.get(recommendedModule.id) ?? 0) : 0,
            reason: recommendation.data?.reason ?? recommended.description ?? null,
          }
        : null,
    },
    streak: streakInfo,
    rhythm,
    weeks,
    activeDays30,
    trend,
    coding,
    lab: { runs: labRuns, maxQubits, challenges: labChallengeCount },
    tutorUses,
    mastery,
    topics: { strong, review, all: scores.length },
    achievements,
    nextAchievement: nextAchievement(achievements),
    feed: activityFeed({ lessons: lessonRows, progress: progressRows, practice: practiceRows, ai: aiRows, lab: labRows }),
    alerts,
    flashcards: { due: dueCards, total: count(flashcardsTotal, "flashcards") },
    notifications: notificationList,
    unreadCount,
    saved: savedList,
    circuits: circuitList,
    sessions: classes.sessions,
    assignments: assignments.filter((task) => !task.done),
    leaderboard,
    certificates: certificateRows.length,
  };
}

export type DashboardView = Awaited<ReturnType<typeof loadDashboard>>;

// --------------------------------------------------------------------
// Classes the learner joined: upcoming sessions and dated assignments.
// Membership rows are only readable with the service role (as on
// /classes), so this reads with it, always filtered to this user.
// --------------------------------------------------------------------

async function loadClasses(userId: string, nowIso: string) {
  const empty = {
    sessions: [] as UpcomingSession[],
    assignments: [] as (Omit<DueAssignment, "done"> & { kind: string; refId: string })[],
    solvedLabs: [] as string[],
  };

  try {
    const admin = createSupabaseAdminClient();
    const members = await admin.from("class_members").select("class_id").eq("user_id", userId);
    const ids = rows<{ class_id: string }>(members, "class members").map((row) => row.class_id);
    if (ids.length === 0) return empty;

    const since = new Date(Date.parse(nowIso) - 8 * 60 * 60 * 1000).toISOString();
    const until = new Date(Date.parse(nowIso) + 7 * 24 * 60 * 60 * 1000).toISOString();

    const [groups, sessions, tasks] = await Promise.all([
      admin.from("classes").select("id, name").in("id", ids),
      admin
        .from("class_sessions")
        .select("id, class_id, title, starts_at, minutes")
        .in("class_id", ids)
        .gte("starts_at", since)
        .lte("starts_at", until)
        .order("starts_at")
        .limit(6),
      admin
        .from("class_assignments")
        .select("id, class_id, kind, ref_id, title, href, due_on")
        .in("class_id", ids)
        .not("due_on", "is", null)
        .order("due_on")
        .limit(20),
    ]);

    const labs = rows<{ id: string; kind: string }>(tasks, "class assignments").filter((row) => row.kind === "lab");
    const solved = labs.length
      ? await admin
          .from("class_lab_results")
          .select("assignment_id")
          .eq("user_id", userId)
          .not("solved_at", "is", null)
          .in("assignment_id", labs.map((row) => row.id))
      : { data: [], error: null };

    const names = new Map(rows<{ id: string; name: string }>(groups, "classes").map((row) => [row.id, row.name]));

    return {
      sessions: rows<{ id: string; class_id: string; title: string; starts_at: string; minutes: number }>(sessions, "class sessions")
        .filter((row) => Date.parse(row.starts_at) + row.minutes * 60 * 1000 > Date.parse(nowIso))
        .map((row) => ({
          id: row.id,
          classId: row.class_id,
          className: names.get(row.class_id) ?? "Your class",
          title: row.title,
          startsAt: row.starts_at,
          minutes: row.minutes,
        })),
      assignments: rows<{ id: string; class_id: string; kind: string; ref_id: string; title: string; href: string; due_on: string }>(
        tasks,
        "class assignments",
      ).map((row) => ({
        id: row.id,
        kind: row.kind,
        refId: row.ref_id,
        title: row.title,
        className: names.get(row.class_id) ?? "Your class",
        // Only site paths; never send a learner off-site from here.
        href: row.href.startsWith("/") && !row.href.startsWith("//") ? row.href : `/classes/${row.class_id}`,
        dueOn: row.due_on,
      })),
      solvedLabs: rows<{ assignment_id: string }>(solved, "lab task results").map((row) => row.assignment_id),
    };
  } catch (error) {
    console.error("[DASHBOARD] classes:", error);
    return empty;
  }
}

// --------------------------------------------------------------------
// Weekly leaderboard place, only for learners who joined it.
// --------------------------------------------------------------------

async function loadLeaderboard(userId: string): Promise<{ joined: boolean; rank: number | null; points: number }> {
  try {
    const admin = createSupabaseAdminClient();
    const { data: member } = await admin
      .from("leaderboard_members")
      .select("blocked")
      .eq("user_id", userId)
      .maybeSingle();
    if (!member || member.blocked) return { joined: false, rank: null, points: 0 };

    const { data, error } = await admin.rpc("weekly_leaderboard");
    if (error) throw error;
    const list = (data ?? []) as { user_id: string; points: number }[];
    const index = list.findIndex((row) => row.user_id === userId);
    return {
      joined: true,
      rank: index >= 0 ? index + 1 : null,
      points: index >= 0 ? Number(list[index].points) : 0,
    };
  } catch (error) {
    console.error("[DASHBOARD] leaderboard:", error);
    return { joined: false, rank: null, points: 0 };
  }
}
