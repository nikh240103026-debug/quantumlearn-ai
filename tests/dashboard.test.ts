import { describe, expect, it } from "vitest";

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
  isLabRun,
  labRunCount,
  masteryOf,
  nextAchievement,
  practiceTrend,
  streakStatus,
  summariseCourses,
  topicScores,
  type LessonRow,
  type ProgressRow,
} from "@/lib/dashboard/insights";

const lessons: LessonRow[] = [
  { id: "l1", course_id: "c1", title: "Qubits", slug: "qubits", description: null, order_index: 1, duration_minutes: 20 },
  { id: "l2", course_id: "c1", title: "Gates", slug: "gates", description: null, order_index: 2, duration_minutes: 30 },
  { id: "l3", course_id: "c1", title: "Measurement", slug: "measurement", description: null, order_index: 3, duration_minutes: 10 },
  { id: "l4", course_id: "c2", title: "Grover", slug: "grover", description: null, order_index: 1, duration_minutes: 15 },
];

const courses = [
  { id: "c1", slug: "quantum-computing-fundamentals", title: "Fundamentals", description: null, level: "Beginner" },
  { id: "c2", slug: "algorithms", title: "Algorithms", description: null, level: "Advanced" },
];

function summarise(progress: ProgressRow[], options: { passed?: string[]; certified?: string[] } = {}) {
  return summariseCourses({
    courses,
    lessons,
    progress,
    enrolledIds: new Set(["c2"]),
    attempts: (options.passed ?? []).map((id) => ({ assessment_id: id, passed: true, submitted_at: null })),
    certifiedCourseIds: new Set(options.certified ?? []),
    finalTestFor: (slug) => (slug === "quantum-computing-fundamentals" ? { id: "final-1", title: "Final test" } : undefined),
  });
}

describe("dashboard streak", () => {
  const row = (current: number, last: string) => ({ current_streak: current, longest_streak: 9, last_activity_date: last });

  it("keeps a streak learned today, warns the day after, and ends it after a missed day", () => {
    expect(streakStatus(row(4, "2026-12-11"), "2026-12-11")).toMatchObject({ current: 4, state: "active" });
    expect(streakStatus(row(4, "2026-12-10"), "2026-12-11")).toMatchObject({ current: 4, state: "at-risk" });
    expect(streakStatus(row(4, "2026-12-08"), "2026-12-11")).toMatchObject({ current: 0, state: "broken", previous: 4 });
    expect(streakStatus(null, "2026-12-11")).toMatchObject({ current: 0, state: "none", longest: 0 });
  });

  it("never reports a longest streak shorter than the current one", () => {
    expect(streakStatus({ current_streak: 12, longest_streak: 3, last_activity_date: "2026-12-11" }, "2026-12-11").longest).toBe(12);
  });
});

describe("dashboard courses", () => {
  it("resumes the lesson in progress, counts minutes left and orders by last studied", () => {
    const list = summarise([
      { lesson_id: "l1", progress: 100, completed: true, completed_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z" },
      { lesson_id: "l3", progress: 50, completed: false, completed_at: null, updated_at: "2026-12-05T10:00:00Z" },
    ]);
    const fundamentals = list.find((c) => c.id === "c1")!;
    expect(fundamentals.next?.slug).toBe("measurement");
    expect(fundamentals.done).toBe(1);
    expect(fundamentals.percent).toBe(33);
    expect(fundamentals.minutesLeft).toBe(30 + 5);
    expect(fundamentals.stage).toBe("learning");
    expect(list[0].id).toBe("c1");
    expect(focusCourse(list)?.id).toBe("c1");
  });

  it("walks through final test, claim and certified", () => {
    const all: ProgressRow[] = ["l1", "l2", "l3"].map((id) => ({
      lesson_id: id,
      progress: 100,
      completed: true,
      completed_at: "2026-12-01T10:00:00Z",
      updated_at: null,
    }));
    expect(summarise(all).find((c) => c.id === "c1")?.stage).toBe("final-test");
    expect(summarise(all, { passed: ["final-1"] }).find((c) => c.id === "c1")?.stage).toBe("claim");
    expect(summarise(all, { passed: ["final-1"], certified: ["c1"] }).find((c) => c.id === "c1")?.stage).toBe("certified");
  });

  it("focuses an enrolled course when nothing was studied yet", () => {
    expect(focusCourse(summarise([]))?.id).toBe("c2");
  });
});

describe("dashboard rhythm", () => {
  it("puts late-night study on the learner's own calendar day", () => {
    // 20:00 UTC on the 10th is 01:30 on the 11th in India.
    const events = [{ at: "2026-12-10T20:00:00Z", kind: "lesson" as const, minutes: 25 }];
    const rhythm = buildRhythm(events, "2026-12-11", "Asia/Kolkata");
    expect(rhythm.todayMinutes).toBe(25);
    const days = rhythm.weeks.flat();
    expect(days.find((d) => d.date === "2026-12-11")?.count).toBe(1);
    expect(days.find((d) => d.date === "2026-12-10")?.count).toBe(0);
    expect(rhythm.weeks).toHaveLength(26);
    expect(rhythm.weeks.every((week) => week.length === 7)).toBe(true);
    // 11 Dec 2026 is a Friday, so Saturday and Sunday are in the future.
    expect(days.filter((d) => d.future).map((d) => d.date)).toEqual(["2026-12-12", "2026-12-13"]);
  });

  it("finds the favourite weekday and part of day", () => {
    const events = ["2026-12-01T13:00:00Z", "2026-12-08T13:30:00Z", "2026-12-09T14:00:00Z"].map((at) => ({
      at,
      kind: "practice" as const,
      minutes: 10,
    }));
    const rhythm = buildRhythm(events, "2026-12-11", "UTC");
    expect(rhythm.activeDays).toBe(3);
    expect(rhythm.favouriteWeekday).toBe("Tuesday");
    expect(rhythm.partOfDay).toEqual({ label: "afternoon", share: 100 });
  });

  it("compares the last 7 days with the 7 before", () => {
    const progress: ProgressRow[] = [
      { lesson_id: "l1", progress: 100, completed: true, completed_at: "2026-12-10T09:00:00Z", updated_at: null },
      { lesson_id: "l2", progress: 100, completed: true, completed_at: "2026-12-01T09:00:00Z", updated_at: null },
    ];
    const practice = [{ id: "p", lesson_slug: null, total_questions: 8, percentage: 50, completed_at: "2026-12-11T09:00:00Z" }];
    const events = buildEvents({ lessons, progress, practice, quizzes: [], ai: [], lab: [] });
    const weeks = compareWeeks(events, practice, progress, "2026-12-11", "UTC");
    const get = (label: string) => weeks.find((w) => w.label === label)!;
    expect(get("Lessons done")).toMatchObject({ now: 1, before: 1 });
    expect(get("Questions answered")).toMatchObject({ now: 8, before: 0 });
    expect(get("Study time")).toMatchObject({ now: 20 + 8, before: 30 });
    expect(get("Active days")).toMatchObject({ now: 2, before: 1 });
  });
});

describe("dashboard scores", () => {
  it("averages practice and quiz scores per lesson", () => {
    const scores = topicScores({
      lessons,
      practice: [
        { id: "a", lesson_slug: "gates", total_questions: 5, percentage: 40, completed_at: "2026-12-01T00:00:00Z" },
        { id: "b", lesson_slug: "unknown", total_questions: 5, percentage: 90, completed_at: null },
      ],
      quizzes: [{ lesson_id: "l2", correct: 2, total: 4, best_correct: 3, updated_at: null }],
    });
    expect(scores).toEqual([expect.objectContaining({ slug: "gates", score: 58, attempts: 2 })]);
  });

  it("reports the recent change only with enough sessions", () => {
    const rows = [40, 50, 60, 80, 90, 100].map((percentage, i) => ({
      id: String(i),
      lesson_slug: null,
      total_questions: 10,
      percentage,
      completed_at: `2026-12-0${i + 1}T00:00:00Z`,
    }));
    const trend = practiceTrend(rows);
    expect(trend).toMatchObject({ average: 70, best: 100, attempts: 6, questions: 60, change: 40 });
    expect(practiceTrend(rows.slice(0, 3)).change).toBeNull();
  });

  it("counts each coding challenge once, capping forged points", () => {
    const row = (id: string, points: number) => ({
      activity_type: "coding_challenge_completed",
      topic: null,
      created_at: null,
      metadata: { challenge_id: id, points },
    });
    expect(codingStats([row("a", 20), row("a", 25), row("b", 9999)])).toEqual({ solved: 2, points: 25 + 35 });
  });

  it("weights mastery 50/25/15/10 and leaves consistency out of the score", () => {
    const list = summarise([{ lesson_id: "l1", progress: 100, completed: true, completed_at: null, updated_at: null }]);
    const mastery = masteryOf({ courses: list, practiceAverage: 80, codingPoints: 40, labRuns: 5, activeDays30: 20 });
    // Lessons: 100 / 4 = 25.
    expect(mastery.overall).toBe(Math.round(25 * 0.5 + 80 * 0.25 + 40 * 0.15 + 50 * 0.1));
    expect(mastery.parts.find((p) => p.key === "consistency")).toMatchObject({ value: 100, weight: 0 });
  });
});

describe("dashboard achievements and feed", () => {
  it("keeps a streak badge after the streak ends and points at the closest badge", () => {
    const list = achievementsFor({
      lessonsDone: 4,
      practiceAttempts: 0,
      bestPractice: 0,
      labRuns: 0,
      labChallenges: 0,
      tutorUses: 0,
      codingSolved: 0,
      longestStreak: 7,
      certificates: 0,
    });
    expect(list.find((a) => a.id === "seven-day-streak")?.earned).toBe(true);
    expect(nextAchievement(list)?.id).toBe("five-lessons");
  });

  it("skips duplicate and page-view rows and sorts newest first", () => {
    const feed = activityFeed({
      lessons,
      progress: [],
      practice: [{ id: "p1", lesson_slug: "gates", total_questions: 10, percentage: 70, completed_at: "2026-12-02T00:00:00Z" }],
      ai: [
        { activity_type: "practice_completed", topic: null, metadata: null, created_at: "2026-12-02T00:00:01Z" },
        { activity_type: "tutor_opened", topic: null, metadata: null, created_at: "2026-12-03T00:00:00Z" },
        { activity_type: "tutor_message", topic: "Entanglement", metadata: null, created_at: "2026-12-04T00:00:00Z" },
      ],
      lab: [{ activity_type: "circuit_run", qubits: 3, shots: 1024, created_at: "2026-12-01T00:00:00Z" }],
    });
    expect(feed.map((item) => item.title)).toEqual([
      "Asked the AI tutor",
      "Practised “Gates”",
      "Ran a 3-qubit circuit",
    ]);
  });
});

describe("dashboard alerts", () => {
  const base = {
    now: new Date("2026-12-11T12:00:00Z"),
    todayKey: "2026-12-11",
    timeZone: "UTC",
    streak: { current: 0, longest: 0, state: "none" as const, previous: 0 },
    focus: null,
    courses: [],
    flashcardsDue: 0,
    sessions: [],
    assignments: [],
    weakest: null,
    unread: 0,
    todayMinutes: 0,
    dailyGoal: 30,
  };

  it("is empty when nothing needs attention", () => {
    expect(buildAlerts(base)).toEqual([]);
  });

  it("puts a live class and a streak at risk above routine reminders", () => {
    const alerts = buildAlerts({
      ...base,
      streak: { current: 5, longest: 5, state: "at-risk", previous: 0 },
      flashcardsDue: 3,
      unread: 2,
      sessions: [
        { id: "s", classId: "k", className: "Physics", title: "Week 3", startsAt: "2026-12-11T11:30:00Z", minutes: 60 },
      ],
      assignments: [
        { id: "t", title: "Read Gates", className: "Physics", href: "/learn/gates", dueOn: "2026-12-10", done: false },
        { id: "u", title: "Done already", className: "Physics", href: "/learn/qubits", dueOn: "2026-12-11", done: true },
      ],
    });
    expect(alerts.map((a) => a.id)).toEqual(["live-s", "streak-risk", "task-t", "flashcards", "unread"]);
    expect(alerts[0]).toMatchObject({ tone: "urgent", href: "/classes/k" });
    expect(alerts[2].title).toBe("Overdue: Read Gates");
  });

  it("celebrates the daily goal", () => {
    expect(buildAlerts({ ...base, todayMinutes: 45 })[0]).toMatchObject({ id: "goal", tone: "success" });
  });
});

describe("dashboard numbers that appear in more than one place", () => {
  it("the mastery total is the weighted sum of the parts it lists", () => {
    const list = summarise([
      { lesson_id: "l1", progress: 100, completed: true, completed_at: null, updated_at: null },
      { lesson_id: "l2", progress: 60, completed: false, completed_at: null, updated_at: null },
    ]);
    const mastery = masteryOf({ courses: list, practiceAverage: 55, codingPoints: 0, labRuns: 12, activeDays30: 3 });
    const weighted = Math.round(mastery.parts.reduce((sum, part) => sum + (part.value * part.weight) / 100, 0));
    expect(mastery.overall).toBe(weighted);
    // A learner with real progress never shows 0%.
    expect(mastery.overall).toBeGreaterThan(0);
    // Lab is capped at 100%.
    expect(mastery.parts.find((part) => part.key === "lab")?.value).toBe(100);
  });

  it("counts lab runs the same way for the card, the calendar and the timeline", () => {
    const lab = [
      { activity_type: "circuit_run", qubits: 2, shots: 1024, created_at: "2026-12-01T10:00:00Z" },
      { activity_type: "measurement", qubits: 1, shots: 1, created_at: "2026-12-02T10:00:00Z" },
      { activity_type: "circuit_reset", qubits: 2, shots: null, created_at: "2026-12-02T11:00:00Z" },
    ];
    const card = labRunCount(lab);
    const calendar = buildEvents({ lessons: [], progress: [], practice: [], quizzes: [], ai: [], lab }).filter(
      (event) => event.kind === "lab",
    ).length;
    const timeline = activityFeed({ lessons: [], progress: [], practice: [], ai: [], lab, limit: 50 }).filter(
      (item) => item.kind === "lab",
    ).length;
    expect(card).toBe(2);
    expect(calendar).toBe(card);
    expect(timeline).toBe(card);
    expect(isLabRun({ activity_type: "circuit_reset" })).toBe(false);
  });

  it("counts active days by the learner's calendar, today included", () => {
    const events = [
      { at: "2026-12-16T01:00:00Z", kind: "lab" as const, minutes: 2 },
      { at: "2026-12-16T05:00:00Z", kind: "lab" as const, minutes: 2 },
      { at: "2026-11-17T12:00:00Z", kind: "lab" as const, minutes: 2 }, // day 30
      { at: "2026-11-16T12:00:00Z", kind: "lab" as const, minutes: 2 }, // day 31: outside
      { at: "2026-12-20T12:00:00Z", kind: "lab" as const, minutes: 2 }, // future: ignored
    ];
    expect(activeDaysInLast(events, 30, "2026-12-16", "UTC")).toBe(2);
    // 2026-12-15T20:00Z is already the 16th in India.
    expect(activeDaysInLast([{ at: "2026-12-15T20:00:00Z", kind: "lab", minutes: 2 }], 1, "2026-12-16", "Asia/Kolkata")).toBe(1);
  });

  it("practice sessions and questions are one count for the header and the trajectory card", () => {
    const practice = [
      { id: "a", lesson_slug: null, total_questions: 5, percentage: 40, completed_at: "2026-12-01T00:00:00Z" },
      { id: "b", lesson_slug: null, total_questions: 10, percentage: 90, completed_at: "2026-12-02T00:00:00Z" },
    ];
    const trend = practiceTrend(practice);
    expect(trend).toMatchObject({ attempts: 2, questions: 15, best: 90, average: 65 });
  });
});
