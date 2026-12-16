/*
 * Dashboard analysis: pure functions over rows the loader read
 * (src/lib/dashboard/load-dashboard.ts). No database access here, so
 * every number on /dashboard can be unit-tested (tests/dashboard.test.ts).
 *
 * Days are the learner's calendar days (their timezone), never UTC
 * slices of a timestamp. Minutes are ESTIMATES built from what was
 * recorded (lesson length, questions answered, lab runs); the page says so.
 */

import { localDateKey } from "@/lib/local-date";

const DAY_MS = 24 * 60 * 60 * 1000;

// ------------------------------------------------------------------
// Input rows
// ------------------------------------------------------------------

export type CourseRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  level: string | null;
};

export type LessonRow = {
  id: string;
  course_id: string;
  title: string;
  slug: string;
  description: string | null;
  order_index: number | null;
  duration_minutes: number | null;
};

export type ProgressRow = {
  lesson_id: string;
  progress: number | null;
  completed: boolean | null;
  completed_at: string | null;
  updated_at: string | null;
};

export type PracticeRow = {
  id: string;
  lesson_slug: string | null;
  total_questions: number | null;
  percentage: number | null;
  completed_at: string | null;
};

export type AiRow = {
  activity_type: string | null;
  topic: string | null;
  metadata: unknown;
  created_at: string | null;
};

export type LabRow = {
  activity_type: string | null;
  qubits: number | null;
  shots: number | null;
  created_at: string | null;
};

export type QuizRow = {
  lesson_id: string;
  correct: number | null;
  total: number | null;
  best_correct: number | null;
  updated_at: string | null;
};

export type AttemptRow = {
  assessment_id: string;
  passed: boolean | null;
  submitted_at: string | null;
};

export type StreakRow = {
  current_streak: number | null;
  longest_streak: number | null;
  last_activity_date: string | null;
} | null;

// ------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function clamp(value: number, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

function time(iso: string | null | undefined): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

// Whole days from date key `a` to date key `b` (both "YYYY-MM-DD").
export function daysBetween(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS,
  );
}

function shiftKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

// 0 = Monday … 6 = Sunday, for a "YYYY-MM-DD" calendar date.
function weekdayOf(key: string): number {
  return (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;
}

function localHour(iso: string, timeZone: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const n = Number(hour);
  return Number.isFinite(n) ? n : null;
}

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

// ------------------------------------------------------------------
// Streak: the stored row only changes when a lesson is completed, so a
// missed day has to be worked out here (it used to show the old number
// forever).
// ------------------------------------------------------------------

export type StreakState = "active" | "at-risk" | "broken" | "none";

export type StreakStatus = {
  current: number;
  longest: number;
  state: StreakState;
  // The streak that just ended, when state is "broken".
  previous: number;
};

export function streakStatus(row: StreakRow, todayKey: string): StreakStatus {
  const stored = Math.max(0, Math.floor(num(row?.current_streak)));
  const longest = Math.max(stored, Math.floor(num(row?.longest_streak)));
  const last = row?.last_activity_date?.slice(0, 10) ?? "";

  if (!last || stored === 0) {
    return { current: 0, longest, state: "none", previous: 0 };
  }

  const gap = daysBetween(last, todayKey);

  if (gap <= 0) return { current: stored, longest, state: "active", previous: 0 };
  if (gap === 1) return { current: stored, longest, state: "at-risk", previous: 0 };
  return { current: 0, longest, state: "broken", previous: stored };
}

// ------------------------------------------------------------------
// Activity events: every recorded thing a learner did, with a time and
// an estimated number of minutes.
// ------------------------------------------------------------------

/*
 * Shared definitions. Every number that appears in more than one place on
 * /dashboard is counted by one of these, so two cards can never disagree.
 */

/** A lab row that counts as a run (a reset or a saved circuit does not). */
export function isLabRun(row: Pick<LabRow, "activity_type">): boolean {
  return row.activity_type === "circuit_run" || row.activity_type === "measurement";
}

export function labRunCount(rows: LabRow[]): number {
  return rows.filter(isLabRun).length;
}

/** Calendar days with any activity in the last `days` days (today included). */
export function activeDaysInLast(events: ActivityEvent[], days: number, todayKey: string, timeZone: string): number {
  const first = shiftKey(todayKey, -(days - 1));
  const seen = new Set<string>();
  for (const event of events) {
    const key = localDateKey(event.at, timeZone);
    if (key && key >= first && key <= todayKey) seen.add(key);
  }
  return seen.size;
}

export type EventKind = "lesson" | "practice" | "quiz" | "lab" | "coding" | "tutor";

export type ActivityEvent = {
  at: string;
  kind: EventKind;
  minutes: number;
};

export function buildEvents(input: {
  lessons: LessonRow[];
  progress: ProgressRow[];
  practice: PracticeRow[];
  quizzes: QuizRow[];
  ai: AiRow[];
  lab: LabRow[];
}): ActivityEvent[] {
  const lessonMinutes = new Map(
    input.lessons.map((lesson) => [lesson.id, num(lesson.duration_minutes) || 10]),
  );
  const events: ActivityEvent[] = [];

  for (const row of input.progress) {
    const minutes = lessonMinutes.get(row.lesson_id) ?? 10;
    if (row.completed) {
      const at = row.completed_at ?? row.updated_at;
      if (at) events.push({ at, kind: "lesson", minutes });
    } else if (row.updated_at && num(row.progress) > 0) {
      events.push({
        at: row.updated_at,
        kind: "lesson",
        minutes: Math.round((minutes * clamp(num(row.progress))) / 100),
      });
    }
  }

  for (const row of input.practice) {
    if (row.completed_at) {
      events.push({
        at: row.completed_at,
        kind: "practice",
        minutes: Math.max(2, Math.round(num(row.total_questions))),
      });
    }
  }

  for (const row of input.quizzes) {
    if (row.updated_at) {
      events.push({
        at: row.updated_at,
        kind: "quiz",
        minutes: Math.max(1, Math.round(num(row.total) / 2)),
      });
    }
  }

  for (const row of input.lab) {
    if (!row.created_at) continue;
    if (isLabRun(row)) {
      events.push({ at: row.created_at, kind: "lab", minutes: 2 });
    }
  }

  for (const row of input.ai) {
    if (!row.created_at) continue;
    if (row.activity_type === "coding_challenge_completed") {
      events.push({ at: row.created_at, kind: "coding", minutes: 8 });
    } else if (
      row.activity_type === "tutor_message" ||
      row.activity_type === "quantum_lab_tutor" ||
      row.activity_type === "analysis_generated"
    ) {
      events.push({ at: row.created_at, kind: "tutor", minutes: 2 });
    }
  }

  return events;
}

// ------------------------------------------------------------------
// Calendar heatmap + rhythm
// ------------------------------------------------------------------

export type HeatDay = {
  date: string;
  count: number;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
  future: boolean;
};

export type Rhythm = {
  // Full weeks, oldest first; each has 7 days Monday → Sunday.
  weeks: HeatDay[][];
  activeDays: number;
  totalMinutes: number;
  bestDay: { date: string; minutes: number } | null;
  weekdayMinutes: number[];
  favouriteWeekday: string | null;
  partOfDay: { label: string; share: number } | null;
  todayMinutes: number;
};

const PARTS = [
  { label: "morning", from: 5, to: 12 },
  { label: "afternoon", from: 12, to: 17 },
  { label: "evening", from: 17, to: 22 },
  { label: "night", from: 22, to: 29 },
];

export function buildRhythm(
  events: ActivityEvent[],
  todayKey: string,
  timeZone: string,
  weeks = 26,
): Rhythm {
  const byDay = new Map<string, { count: number; minutes: number }>();
  const partCounts = [0, 0, 0, 0];

  for (const event of events) {
    const key = localDateKey(event.at, timeZone);
    if (!key) continue;
    const day = byDay.get(key) ?? { count: 0, minutes: 0 };
    day.count += 1;
    day.minutes += event.minutes;
    byDay.set(key, day);

    const hour = localHour(event.at, timeZone);
    if (hour !== null) {
      const h = hour < 5 ? hour + 24 : hour;
      const index = PARTS.findIndex((part) => h >= part.from && h < part.to);
      if (index >= 0) partCounts[index] += 1;
    }
  }

  // The grid ends with the week that contains today.
  const lastSunday = shiftKey(todayKey, 6 - weekdayOf(todayKey));
  const start = shiftKey(lastSunday, -(weeks * 7 - 1));

  const maxMinutes = Math.max(
    1,
    ...[...byDay.entries()]
      .filter(([key]) => key >= start && key <= todayKey)
      .map(([, day]) => day.minutes),
  );

  const grid: HeatDay[][] = [];
  const weekdayMinutes = [0, 0, 0, 0, 0, 0, 0];
  let activeDays = 0;
  let totalMinutes = 0;
  let bestDay: Rhythm["bestDay"] = null;

  for (let w = 0; w < weeks; w++) {
    const week: HeatDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = shiftKey(start, w * 7 + d);
      const future = date > todayKey;
      const day = future ? undefined : byDay.get(date);
      const minutes = day?.minutes ?? 0;
      const count = day?.count ?? 0;
      const ratio = minutes / maxMinutes;
      const level: HeatDay["level"] =
        count === 0 ? 0 : ratio > 0.75 ? 4 : ratio > 0.45 ? 3 : ratio > 0.2 ? 2 : 1;

      if (count > 0) {
        activeDays += 1;
        totalMinutes += minutes;
        weekdayMinutes[d] += minutes;
        if (!bestDay || minutes > bestDay.minutes) bestDay = { date, minutes };
      }
      week.push({ date, count, minutes, level, future });
    }
    grid.push(week);
  }

  const topWeekday = weekdayMinutes.indexOf(Math.max(...weekdayMinutes));
  const totalParts = partCounts.reduce((a, b) => a + b, 0);
  const topPart = partCounts.indexOf(Math.max(...partCounts));

  return {
    weeks: grid,
    activeDays,
    totalMinutes,
    bestDay,
    weekdayMinutes,
    favouriteWeekday: activeDays >= 3 ? WEEKDAYS[topWeekday] : null,
    partOfDay:
      totalParts >= 3
        ? { label: PARTS[topPart].label, share: Math.round((partCounts[topPart] / totalParts) * 100) }
        : null,
    todayMinutes: byDay.get(todayKey)?.minutes ?? 0,
  };
}

// ------------------------------------------------------------------
// This week vs the week before (rolling 7 days, so Monday mornings
// don't always look like a collapse).
// ------------------------------------------------------------------

export type WeekMetric = { label: string; now: number; before: number; unit?: string };

export function compareWeeks(
  events: ActivityEvent[],
  practice: PracticeRow[],
  progress: ProgressRow[],
  todayKey: string,
  timeZone: string,
): WeekMetric[] {
  const thisStart = shiftKey(todayKey, -6);
  const lastStart = shiftKey(todayKey, -13);

  function bucket(iso: string | null): "now" | "before" | null {
    if (!iso) return null;
    const key = localDateKey(iso, timeZone);
    if (!key || key > todayKey) return null;
    if (key >= thisStart) return "now";
    if (key >= lastStart) return "before";
    return null;
  }

  const metric = (label: string, unit?: string): WeekMetric => ({ label, now: 0, before: 0, unit });
  const minutes = metric("Study time", "min");
  const days = metric("Active days");
  const lessons = metric("Lessons done");
  const questions = metric("Questions answered");
  const labRuns = metric("Lab runs");

  const daySets = { now: new Set<string>(), before: new Set<string>() };

  for (const event of events) {
    const slot = bucket(event.at);
    if (!slot) continue;
    minutes[slot] += event.minutes;
    const key = localDateKey(event.at, timeZone);
    if (key) daySets[slot].add(key);
    if (event.kind === "lab") labRuns[slot] += 1;
  }

  days.now = daySets.now.size;
  days.before = daySets.before.size;

  for (const row of progress) {
    if (!row.completed) continue;
    const slot = bucket(row.completed_at ?? row.updated_at);
    if (slot) lessons[slot] += 1;
  }

  for (const row of practice) {
    const slot = bucket(row.completed_at);
    if (slot) questions[slot] += Math.max(0, Math.round(num(row.total_questions)));
  }

  return [minutes, days, lessons, questions, labRuns];
}

// ------------------------------------------------------------------
// Courses: progress, what's next, and where the certificate stands.
// ------------------------------------------------------------------

export type CourseStage = "not-started" | "learning" | "final-test" | "claim" | "certified";

export type CourseSummary = {
  id: string;
  slug: string;
  title: string;
  level: string | null;
  enrolled: boolean;
  total: number;
  done: number;
  percent: number;
  minutesLeft: number;
  lastTouched: number;
  next: { title: string; slug: string; number: number; progress: number } | null;
  stage: CourseStage;
  finalTest: { id: string; title: string; passed: boolean } | null;
  lessons: { id: string; title: string; slug: string; number: number; minutes: number; done: boolean; progress: number }[];
};

export function summariseCourses(input: {
  courses: CourseRow[];
  lessons: LessonRow[];
  progress: ProgressRow[];
  enrolledIds: Set<string>;
  attempts: AttemptRow[];
  certifiedCourseIds: Set<string>;
  finalTestFor: (slug: string) => { id: string; title: string } | undefined;
}): CourseSummary[] {
  const progressByLesson = new Map(input.progress.map((row) => [row.lesson_id, row]));
  const passed = new Set(
    input.attempts.filter((a) => a.passed === true).map((a) => a.assessment_id),
  );

  const summaries: CourseSummary[] = [];

  for (const course of input.courses) {
    const own = input.lessons
      .filter((lesson) => lesson.course_id === course.id)
      .sort((a, b) => num(a.order_index) - num(b.order_index));
    if (own.length === 0) continue;

    const lessons = own.map((lesson, index) => {
      const row = progressByLesson.get(lesson.id);
      return {
        id: lesson.id,
        title: lesson.title,
        slug: lesson.slug,
        number: num(lesson.order_index) || index + 1,
        minutes: num(lesson.duration_minutes),
        done: row?.completed === true,
        progress: row?.completed ? 100 : clamp(Math.round(num(row?.progress))),
      };
    });

    const done = lessons.filter((lesson) => lesson.done).length;
    const touched = own
      .map((lesson) => progressByLesson.get(lesson.id))
      .filter(Boolean)
      .map((row) => Math.max(time(row?.updated_at), time(row?.completed_at)));
    const lastTouched = touched.length ? Math.max(...touched) : 0;

    // Resume a lesson already under way, else the first one not done.
    const inProgress = lessons
      .filter((lesson) => !lesson.done && lesson.progress > 0)
      .sort(
        (a, b) =>
          time(progressByLesson.get(b.id)?.updated_at) -
          time(progressByLesson.get(a.id)?.updated_at),
      )[0];
    const nextLesson = inProgress ?? lessons.find((lesson) => !lesson.done) ?? null;

    const final = input.finalTestFor(course.slug);
    const finalPassed = final ? passed.has(final.id) : true;
    const allDone = done === lessons.length;
    const certified = input.certifiedCourseIds.has(course.id);

    const stage: CourseStage = certified
      ? "certified"
      : allDone
        ? finalPassed
          ? "claim"
          : "final-test"
        : done > 0 || lessons.some((lesson) => lesson.progress > 0)
          ? "learning"
          : "not-started";

    summaries.push({
      id: course.id,
      slug: course.slug,
      title: course.title,
      level: course.level,
      enrolled: input.enrolledIds.has(course.id),
      total: lessons.length,
      done,
      percent: Math.round((done / lessons.length) * 100),
      minutesLeft: lessons
        .filter((lesson) => !lesson.done)
        .reduce((sum, lesson) => sum + Math.round((lesson.minutes * (100 - lesson.progress)) / 100), 0),
      lastTouched,
      next: nextLesson
        ? { title: nextLesson.title, slug: nextLesson.slug, number: nextLesson.number, progress: nextLesson.progress }
        : null,
      stage,
      finalTest: final ? { id: final.id, title: final.title, passed: finalPassed } : null,
      lessons,
    });
  }

  // Most recently studied first, then enrolled, then the rest in order.
  return summaries.sort(
    (a, b) =>
      b.lastTouched - a.lastTouched ||
      Number(b.enrolled) - Number(a.enrolled),
  );
}

// The course a learner is "on": the one they touched last, else one
// they enrolled in, else the first course with lessons.
export function focusCourse(courses: CourseSummary[]): CourseSummary | null {
  return (
    courses.find((course) => course.lastTouched > 0 && course.stage !== "certified") ??
    courses.find((course) => course.enrolled && course.stage !== "certified") ??
    courses.find((course) => course.stage !== "certified") ??
    courses[0] ??
    null
  );
}

// ------------------------------------------------------------------
// Topic strengths: practice scores + lesson quiz scores per lesson.
// ------------------------------------------------------------------

export type TopicScore = {
  slug: string;
  title: string;
  score: number;
  attempts: number;
  lastAt: number;
};

export function topicScores(input: {
  lessons: LessonRow[];
  practice: PracticeRow[];
  quizzes: QuizRow[];
}): TopicScore[] {
  const bySlug = new Map(input.lessons.map((lesson) => [lesson.slug, lesson]));
  const byId = new Map(input.lessons.map((lesson) => [lesson.id, lesson]));
  const tally = new Map<string, { sum: number; n: number; lastAt: number }>();

  function add(slug: string, percent: number, at: string | null) {
    const entry = tally.get(slug) ?? { sum: 0, n: 0, lastAt: 0 };
    entry.sum += clamp(percent);
    entry.n += 1;
    entry.lastAt = Math.max(entry.lastAt, time(at));
    tally.set(slug, entry);
  }

  for (const row of input.practice) {
    if (row.lesson_slug && bySlug.has(row.lesson_slug)) {
      add(row.lesson_slug, num(row.percentage), row.completed_at);
    }
  }

  for (const row of input.quizzes) {
    const lesson = byId.get(row.lesson_id);
    const total = num(row.total);
    if (lesson && total > 0) {
      add(lesson.slug, (num(row.best_correct ?? row.correct) / total) * 100, row.updated_at);
    }
  }

  return [...tally.entries()]
    .map(([slug, entry]) => ({
      slug,
      title: bySlug.get(slug)?.title ?? slug,
      score: Math.round(entry.sum / entry.n),
      attempts: entry.n,
      lastAt: entry.lastAt,
    }))
    .sort((a, b) => b.score - a.score || b.attempts - a.attempts);
}

// ------------------------------------------------------------------
// Practice trend
// ------------------------------------------------------------------

export type PracticeTrend = {
  points: { value: number; at: string | null }[];
  average: number;
  best: number;
  attempts: number;
  questions: number;
  // Average of the last 3 minus the 3 before; null with < 4 results.
  change: number | null;
};

export function practiceTrend(practice: PracticeRow[], last = 12): PracticeTrend {
  const sorted = [...practice].sort((a, b) => time(a.completed_at) - time(b.completed_at));
  const scores = sorted.map((row) => clamp(Math.round(num(row.percentage))));
  const avg = (list: number[]) =>
    list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 0;

  const recent = scores.slice(-3);
  const earlier = scores.slice(-6, -3);

  return {
    points: sorted.slice(-last).map((row) => ({
      value: clamp(Math.round(num(row.percentage))),
      at: row.completed_at,
    })),
    average: avg(scores),
    best: scores.length ? Math.max(...scores) : 0,
    attempts: scores.length,
    questions: sorted.reduce((sum, row) => sum + Math.max(0, Math.round(num(row.total_questions))), 0),
    change: scores.length >= 4 && earlier.length ? avg(recent) - avg(earlier) : null,
  };
}

// ------------------------------------------------------------------
// Mastery: the same transparent weights as lib/progress/progress-engine
// (50 lessons, 25 practice, 15 coding, 10 lab), across every course.
// ------------------------------------------------------------------

export type Mastery = {
  overall: number;
  parts: { key: string; label: string; value: number; weight: number }[];
};

export function masteryOf(input: {
  courses: CourseSummary[];
  practiceAverage: number;
  codingPoints: number;
  labRuns: number;
  activeDays30: number;
}): Mastery {
  const lessons = input.courses.flatMap((course) => course.lessons);
  const lessonValue = lessons.length
    ? Math.round(lessons.reduce((sum, lesson) => sum + lesson.progress, 0) / lessons.length)
    : 0;
  const coding = clamp(input.codingPoints);
  const lab = clamp(input.labRuns * 10);
  const consistency = clamp(Math.round((input.activeDays30 / 20) * 100));

  const parts = [
    { key: "lessons", label: "Lessons", value: lessonValue, weight: 50 },
    { key: "practice", label: "Practice", value: clamp(input.practiceAverage), weight: 25 },
    { key: "coding", label: "Coding", value: coding, weight: 15 },
    { key: "lab", label: "Quantum Lab", value: lab, weight: 10 },
    // Shown on the radar, not part of the score.
    { key: "consistency", label: "Consistency", value: consistency, weight: 0 },
  ];

  const overall = Math.round(
    parts.reduce((sum, part) => sum + (part.value * part.weight) / 100, 0),
  );

  return { overall: clamp(overall), parts };
}

// Best points per coding challenge, capped like the progress engine.
export function codingStats(ai: AiRow[]) {
  const best = new Map<string, number>();
  for (const row of ai) {
    if (row.activity_type !== "coding_challenge_completed") continue;
    const meta =
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {};
    if (typeof meta.challenge_id !== "string") continue;
    const points = Math.min(35, Math.max(0, num(meta.points)));
    best.set(meta.challenge_id, Math.max(best.get(meta.challenge_id) ?? 0, points));
  }
  let points = 0;
  for (const value of best.values()) points += value;
  return { solved: best.size, points };
}

// ------------------------------------------------------------------
// Achievements
// ------------------------------------------------------------------

export type Achievement = {
  id: string;
  title: string;
  description: string;
  icon: "book" | "compass" | "rocket" | "target" | "award" | "flask" | "puzzle" | "sparkles" | "flame" | "code" | "medal";
  progress: number;
  target: number;
  earned: boolean;
};

export function achievementsFor(input: {
  lessonsDone: number;
  practiceAttempts: number;
  bestPractice: number;
  labRuns: number;
  labChallenges: number;
  tutorUses: number;
  codingSolved: number;
  longestStreak: number;
  certificates: number;
}): Achievement[] {
  const make = (
    id: string,
    title: string,
    description: string,
    icon: Achievement["icon"],
    value: number,
    target: number,
  ): Achievement => ({
    id,
    title,
    description,
    icon,
    progress: Math.min(Math.max(0, value), target),
    target,
    earned: value >= target,
  });

  return [
    make("first-lesson", "First Step", "Complete your first lesson.", "book", input.lessonsDone, 1),
    make("five-lessons", "Quantum Explorer", "Complete five lessons.", "compass", input.lessonsDone, 5),
    make("fifteen-lessons", "Deep Diver", "Complete fifteen lessons.", "rocket", input.lessonsDone, 15),
    make("practice-starter", "Practice Starter", "Finish five practice sessions.", "target", input.practiceAttempts, 5),
    make("perfect-score", "Perfect Score", "Score 100% in a practice session.", "award", input.bestPractice >= 100 ? 1 : 0, 1),
    make("lab-explorer", "Lab Explorer", "Run ten quantum circuits.", "flask", input.labRuns, 10),
    make("lab-challenger", "Puzzle Solver", "Solve three Quantum Lab challenges.", "puzzle", input.labChallenges, 3),
    make("coder", "Circuit Coder", "Solve three coding challenges.", "code", input.codingSolved, 3),
    make("ai-learner", "Curious Mind", "Ask the AI tutor ten questions.", "sparkles", input.tutorUses, 10),
    // Longest, not current: a missed day shouldn't take a badge away.
    make("seven-day-streak", "Consistent Learner", "Reach a seven-day learning streak.", "flame", input.longestStreak, 7),
    make("certified", "Certified", "Earn your first certificate.", "medal", input.certificates, 1),
  ];
}

// The unearned achievement closest to done.
export function nextAchievement(list: Achievement[]): Achievement | null {
  return (
    list
      .filter((item) => !item.earned)
      .sort((a, b) => b.progress / b.target - a.progress / a.target)[0] ?? null
  );
}

// ------------------------------------------------------------------
// Activity feed
// ------------------------------------------------------------------

export type FeedItem = {
  id: string;
  kind: EventKind;
  title: string;
  detail: string;
  at: string;
  href: string;
};

const TUTOR_TITLES: Record<string, string> = {
  tutor_message: "Asked the AI tutor",
  quantum_lab_tutor: "Asked the lab tutor",
  analysis_generated: "Generated a learning path",
};

export function activityFeed(input: {
  lessons: LessonRow[];
  progress: ProgressRow[];
  practice: PracticeRow[];
  ai: AiRow[];
  lab: LabRow[];
  limit?: number;
}): FeedItem[] {
  const lessonById = new Map(input.lessons.map((lesson) => [lesson.id, lesson]));
  const lessonBySlug = new Map(input.lessons.map((lesson) => [lesson.slug, lesson]));
  const items: FeedItem[] = [];

  for (const row of input.progress) {
    const lesson = lessonById.get(row.lesson_id);
    const at = row.completed ? (row.completed_at ?? row.updated_at) : row.updated_at;
    if (!lesson || !at) continue;
    items.push({
      id: `lesson-${row.lesson_id}`,
      kind: "lesson",
      title: row.completed ? `Completed “${lesson.title}”` : `Studied “${lesson.title}”`,
      detail: row.completed ? "Lesson finished" : `${clamp(Math.round(num(row.progress)))}% through`,
      at,
      href: `/learn/${lesson.slug}`,
    });
  }

  for (const row of input.practice) {
    if (!row.completed_at) continue;
    const lesson = row.lesson_slug ? lessonBySlug.get(row.lesson_slug) : undefined;
    items.push({
      id: `practice-${row.id}`,
      kind: "practice",
      title: lesson ? `Practised “${lesson.title}”` : "Finished a practice session",
      detail: `${clamp(Math.round(num(row.percentage)))}% on ${Math.max(0, Math.round(num(row.total_questions)))} questions`,
      at: row.completed_at,
      href: "/practice",
    });
  }

  input.lab.forEach((row, index) => {
    if (!row.created_at || !isLabRun(row)) return;
    const qubits = Math.max(0, Math.round(num(row.qubits)));
    items.push({
      id: `lab-${index}-${row.created_at}`,
      kind: "lab",
      title: `Ran a ${qubits}-qubit circuit`,
      detail: row.shots ? `${num(row.shots).toLocaleString("en-IN")} shots` : "Quantum Lab",
      at: row.created_at,
      href: "/quantum-lab",
    });
  });

  input.ai.forEach((row, index) => {
    if (!row.created_at) return;
    if (row.activity_type === "coding_challenge_completed") {
      items.push({
        id: `coding-${index}-${row.created_at}`,
        kind: "coding",
        title: "Solved a coding challenge",
        detail: row.topic ?? "Coding",
        at: row.created_at,
        href: "/coding",
      });
      return;
    }
    // practice_completed duplicates a practice_results row; tutor_opened
    // and recommendation_opened are page views, not learning.
    const title = row.activity_type ? TUTOR_TITLES[row.activity_type] : undefined;
    if (!title) return;
    items.push({
      id: `tutor-${index}-${row.created_at}`,
      kind: "tutor",
      title,
      detail: row.topic ?? "AI tutor",
      at: row.created_at,
      href: row.activity_type === "quantum_lab_tutor" ? "/quantum-lab" : "/ai-tutor",
    });
  });

  return items
    .sort((a, b) => time(b.at) - time(a.at))
    .slice(0, input.limit ?? 8);
}

// ------------------------------------------------------------------
// Alerts: what needs attention today, most important first.
// ------------------------------------------------------------------

export type AlertTone = "urgent" | "attention" | "info" | "success";

export type Alert = {
  id: string;
  tone: AlertTone;
  title: string;
  detail: string;
  href: string;
  action: string;
};

export type UpcomingSession = {
  id: string;
  classId: string;
  className: string;
  title: string;
  startsAt: string;
  minutes: number;
};

export type DueAssignment = {
  id: string;
  title: string;
  className: string;
  href: string;
  dueOn: string;
  done: boolean;
};

export function buildAlerts(input: {
  now: Date;
  todayKey: string;
  timeZone: string;
  streak: StreakStatus;
  focus: CourseSummary | null;
  courses: CourseSummary[];
  flashcardsDue: number;
  sessions: UpcomingSession[];
  assignments: DueAssignment[];
  weakest: TopicScore | null;
  unread: number;
  todayMinutes: number;
  dailyGoal: number;
}): Alert[] {
  const alerts: (Alert & { rank: number })[] = [];
  const now = input.now.getTime();
  const resume = input.focus?.next
    ? `/learn/${input.focus.next.slug}`
    : "/courses";

  for (const session of input.sessions) {
    const start = time(session.startsAt);
    const end = start + session.minutes * 60 * 1000;
    if (start <= now && now < end) {
      alerts.push({
        rank: 100,
        id: `live-${session.id}`,
        tone: "urgent",
        title: `Live now: ${session.title}`,
        detail: `${session.className} started at ${formatClock(session.startsAt, input.timeZone)}.`,
        href: `/classes/${session.classId}`,
        action: "Join class",
      });
    } else if (start > now && start - now <= DAY_MS) {
      alerts.push({
        rank: 80,
        id: `soon-${session.id}`,
        tone: "attention",
        title: `${session.title} starts ${relativeStart(start - now)}`,
        detail: `${session.className} · ${session.minutes} min`,
        href: `/classes/${session.classId}`,
        action: "View class",
      });
    }
  }

  if (input.streak.state === "at-risk" && input.streak.current > 0) {
    alerts.push({
      rank: 90,
      id: "streak-risk",
      tone: "urgent",
      title: `Keep your ${input.streak.current}-day streak alive`,
      detail: "Finish a lesson today, or the streak resets at midnight.",
      href: resume,
      action: "Learn now",
    });
  }

  for (const task of input.assignments) {
    if (task.done) continue;
    const days = daysBetween(input.todayKey, task.dueOn);
    if (days > 3) continue;
    alerts.push({
      rank: days < 0 ? 85 : 75 - days,
      id: `task-${task.id}`,
      tone: days <= 0 ? "urgent" : "attention",
      title: days < 0 ? `Overdue: ${task.title}` : days === 0 ? `Due today: ${task.title}` : `${task.title} is due in ${days} ${days === 1 ? "day" : "days"}`,
      detail: `Set by ${task.className}`,
      href: task.href,
      action: "Open",
    });
  }

  for (const course of input.courses) {
    if (course.stage === "claim") {
      alerts.push({
        rank: 70,
        id: `claim-${course.id}`,
        tone: "success",
        title: `Your ${course.title} certificate is ready`,
        detail: "Every requirement is met. Claim it to get a verifiable link.",
        href: "/certificates",
        action: "Claim",
      });
    } else if (course.stage === "final-test" && course.finalTest) {
      alerts.push({
        rank: 65,
        id: `final-${course.id}`,
        tone: "attention",
        title: `Final test unlocked: ${course.title}`,
        detail: "You finished every lesson. Pass the final test to earn the certificate.",
        href: `/practice/assessment/${course.finalTest.id}`,
        action: "Take the test",
      });
    }
  }

  if (input.flashcardsDue > 0) {
    alerts.push({
      rank: 50,
      id: "flashcards",
      tone: "info",
      title: `${input.flashcardsDue} ${input.flashcardsDue === 1 ? "flashcard is" : "flashcards are"} due`,
      detail: "A short review now keeps them in long-term memory.",
      href: "/flashcards",
      action: "Review",
    });
  }

  if (input.weakest && input.weakest.score < 60) {
    alerts.push({
      rank: 40,
      id: `weak-${input.weakest.slug}`,
      tone: "info",
      title: `Revisit “${input.weakest.title}”`,
      detail: `Your average there is ${input.weakest.score}%. Rereading it usually lifts the score.`,
      href: `/learn/${input.weakest.slug}`,
      action: "Review lesson",
    });
  }

  if (input.streak.state === "broken" && input.streak.previous >= 2) {
    alerts.push({
      rank: 35,
      id: "streak-broken",
      tone: "info",
      title: `Your ${input.streak.previous}-day streak ended`,
      detail: "Finish one lesson today to start a new one.",
      href: resume,
      action: "Start again",
    });
  }

  if (input.unread > 0) {
    alerts.push({
      rank: 30,
      id: "unread",
      tone: "info",
      title: `${input.unread} unread ${input.unread === 1 ? "notification" : "notifications"}`,
      detail: "Replies, results and updates from QuantumLearn.",
      href: "#inbox",
      action: "Read",
    });
  }

  if (input.todayMinutes >= input.dailyGoal && input.dailyGoal > 0) {
    alerts.push({
      rank: 20,
      id: "goal",
      tone: "success",
      title: "Daily goal reached",
      detail: `About ${input.todayMinutes} minutes of learning today. Nice work.`,
      href: "#insights",
      action: "See insights",
    });
  }

  return alerts
    .sort((a, b) => b.rank - a.rank)
    .map((alert) => ({
      id: alert.id,
      tone: alert.tone,
      title: alert.title,
      detail: alert.detail,
      href: alert.href,
      action: alert.action,
    }));
}

function formatClock(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone });
}

function relativeStart(ms: number) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  return `in ${hours} ${hours === 1 ? "hour" : "hours"}`;
}
