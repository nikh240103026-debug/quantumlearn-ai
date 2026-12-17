import "server-only";

import type { ApiContext } from "@/lib/api-route";
import { combineTopicProgress, linkRows } from "@/lib/curriculum/topic-progress";

export type TopicScore = { key: string; title: string; correct: number; total: number; percent: number; href: string; source: string };
export type ProgressReport = {
  weak: TopicScore[];
  improving: TopicScore[];
  strong: TopicScore[];
  untested: { title: string; href: string }[];
  /**
   * Curriculum topics whose lessons are all done but whose practice hasn't
   * reached the bar yet, so the topic isn't complete (lib/curriculum/topic-progress).
   */
  practiseNext: { title: string; href: string; percent: number }[];
};

/** Fewer answers than this say too little to call a topic weak or strong. */
const MIN_ANSWERS = 3;
const WEAK_BELOW = 60;
const STRONG_FROM = 80;

type Row = Omit<TopicScore, "percent">;

export function sortTopics(rows: Row[]): Pick<ProgressReport, "weak" | "improving" | "strong"> {
  const scored = rows
    .filter((row) => row.total >= MIN_ANSWERS)
    .map((row) => ({ ...row, percent: Math.round((row.correct / row.total) * 100) }))
    .sort((a, b) => a.percent - b.percent || b.total - a.total);

  return {
    weak: scored.filter((row) => row.percent < WEAK_BELOW),
    improving: scored.filter((row) => row.percent >= WEAK_BELOW && row.percent < STRONG_FROM),
    strong: scored.filter((row) => row.percent >= STRONG_FROM).reverse(),
  };
}

export async function getProgressReport({ admin, supabase, user }: ApiContext): Promise<ProgressReport> {
  const [quizzes, lessons, practice, attempts, completed, links, topicList] = await Promise.all([
    admin.from("lesson_quiz_results").select("lesson_id, correct, total").eq("user_id", user.id),
    supabase.from("lessons").select("id, title, slug").eq("is_published", true).order("order_index"),
    admin
      .from("curriculum_topic_progress")
      .select("topic_id, progress_percent, questions_answered, questions_correct")
      .eq("user_id", user.id),
    admin
      .from("assessment_attempts")
      .select("assessment_id, topic_results")
      .eq("user_id", user.id)
      .order("submitted_at", { ascending: false })
      .limit(5),
    admin.from("user_progress").select("lesson_id").eq("user_id", user.id).eq("completed", true),
    supabase.from("lesson_topics").select("lesson_id, topic_id"),
    supabase.from("curriculum_topics").select("id, title, module_id").eq("is_published", true).order("order_index"),
  ]);

  // Each source is independent: one failing must not hide the others.
  for (const result of [quizzes, lessons, practice, attempts, completed, topicList]) {
    if (result.error) console.error("[PROGRESS_REPORT]", result.error);
  }

  const rows: Row[] = [];
  const lessonById = new Map((lessons.data ?? []).map((lesson) => [lesson.id, lesson]));

  for (const quiz of quizzes.data ?? []) {
    const lesson = lessonById.get(quiz.lesson_id);
    if (lesson) {
      rows.push({ key: `quiz:${lesson.id}`, title: lesson.title, correct: quiz.correct, total: quiz.total, href: `/learn/${lesson.slug}`, source: "Lesson quiz" });
    }
  }

  const answered = (practice.data ?? []).filter((row) => Number(row.questions_answered) > 0);
  if (answered.length) {
    const topics = await supabase
      .from("curriculum_topics")
      .select("id, title, module_id")
      .in("id", answered.map((row) => row.topic_id));
    if (topics.error) console.error("[PROGRESS_REPORT]", topics.error);

    for (const topic of topics.data ?? []) {
      const row = answered.find((item) => item.topic_id === topic.id)!;
      rows.push({
        key: `practice:${topic.id}`,
        title: topic.title,
        correct: Number(row.questions_correct) || 0,
        total: Number(row.questions_answered),
        href: `/practice?topicId=${encodeURIComponent(topic.id)}&moduleId=${encodeURIComponent(topic.module_id)}`,
        source: "Practice",
      });
    }
  }

  const tests = new Map<string, Row>();
  for (const attempt of attempts.data ?? []) {
    for (const [topic, result] of Object.entries((attempt.topic_results ?? {}) as Record<string, [number, number]>)) {
      const key = `test:${attempt.assessment_id}:${topic}`;
      const row = tests.get(key) ?? { key, title: topic, correct: 0, total: 0, href: `/practice/assessment/${attempt.assessment_id}`, source: "Tests" };
      row.correct += result[0];
      row.total += result[1];
      tests.set(key, row);
    }
  }
  rows.push(...tests.values());

  const quizzed = new Set((quizzes.data ?? []).map((quiz) => quiz.lesson_id));
  const untested = (completed.data ?? [])
    .filter((row) => !quizzed.has(row.lesson_id) && lessonById.has(row.lesson_id))
    .map((row) => lessonById.get(row.lesson_id)!)
    .map((lesson) => ({ title: lesson.title, href: `/learn/${lesson.slug}` }));

  // Topics whose lessons are done but whose practice isn't, by the same
  // rule the roadmap uses.
  const progress = combineTopicProgress({
    topicIds: (topicList.data ?? []).map((topic) => topic.id),
    practice: practice.data ?? [],
    links: linkRows(links, "PROGRESS_REPORT"),
    publishedLessonIds: new Set(lessonById.keys()),
    completedLessonIds: new Set((completed.data ?? []).map((row) => row.lesson_id)),
  });
  const practiseNext = (topicList.data ?? [])
    .map((topic) => ({ topic, state: progress.get(topic.id)! }))
    .filter(({ state }) => state.linkedLessons > 0 && state.completedLessons === state.linkedLessons && !state.completed)
    .map(({ topic, state }) => ({
      title: topic.title,
      href: `/practice?topicId=${encodeURIComponent(topic.id)}&moduleId=${encodeURIComponent(topic.module_id)}`,
      percent: state.percent,
    }));

  return { ...sortTopics(rows), untested, practiseNext };
}
