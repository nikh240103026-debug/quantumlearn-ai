import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Topic progress: the one rule, used everywhere progress is shown (the
 * roadmap, the dashboard, the progress report and the recommendations).
 *
 *   * A topic with published linked lessons (lesson_topics):
 *       50% x the share of those lessons the learner has completed
 *     + 50% x the practice progress (curriculum_topic_progress).
 *   * A topic with no published linked lessons: practice only, as before.
 *   * A topic is completed only when all its published linked lessons are
 *     done AND practice has reached TOPIC_COMPLETE_PERCENT.
 *
 * The lesson half is worked out when progress is read, from user_progress,
 * so nothing is stored and nothing needs a backfill. Unpublished lessons
 * are ignored. Until the lesson_topics migration has run, every topic is
 * practice only.
 */

/** Practice progress at which a topic counts as done (unchanged). */
export const TOPIC_COMPLETE_PERCENT = 80;

export type TopicProgress = {
  /** 0-100, whole number: what the learner sees. */
  percent: number;
  completed: boolean;
  /** Practice progress, 0-100, as stored in curriculum_topic_progress. */
  practicePercent: number;
  /** Published lessons linked to the topic. */
  linkedLessons: number;
  /** How many of them the learner has completed. */
  completedLessons: number;
};

function clampPercent(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : 0;
}

function count(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
}

/** The rule itself, for one topic. */
export function topicProgress(parts: {
  practicePercent: number | null | undefined;
  linkedLessons: number;
  completedLessons: number;
}): TopicProgress {
  const practicePercent = clampPercent(parts.practicePercent);
  const linkedLessons = count(parts.linkedLessons);
  const completedLessons = Math.min(linkedLessons, count(parts.completedLessons));
  const practiceDone = practicePercent >= TOPIC_COMPLETE_PERCENT;

  if (linkedLessons === 0) {
    return { percent: Math.round(practicePercent), completed: practiceDone, practicePercent, linkedLessons, completedLessons };
  }

  const lessonShare = completedLessons / linkedLessons;
  return {
    percent: Math.round(50 * lessonShare + 0.5 * practicePercent),
    completed: completedLessons === linkedLessons && practiceDone,
    practicePercent,
    linkedLessons,
    completedLessons,
  };
}

export type TopicProgressRows = {
  topicIds: Iterable<string>;
  /** The learner's curriculum_topic_progress rows. */
  practice: ReadonlyArray<{ topic_id: string; progress_percent: number | string | null }>;
  /** lesson_topics rows. */
  links: ReadonlyArray<{ lesson_id: string; topic_id: string }>;
  /** Ids of published lessons. Links to any other lesson are ignored. */
  publishedLessonIds: ReadonlySet<string>;
  /** Ids of lessons the learner has completed. */
  completedLessonIds: ReadonlySet<string>;
};

/** Progress of every topic in `topicIds`, from rows the caller has already read. */
export function combineTopicProgress(rows: TopicProgressRows): Map<string, TopicProgress> {
  const practice = new Map(rows.practice.map((row) => [String(row.topic_id), Number(row.progress_percent ?? 0)]));

  const lessonsOf = new Map<string, Set<string>>();
  for (const link of rows.links) {
    const lessonId = String(link.lesson_id);
    if (!rows.publishedLessonIds.has(lessonId)) continue;
    const topicId = String(link.topic_id);
    if (!lessonsOf.has(topicId)) lessonsOf.set(topicId, new Set());
    lessonsOf.get(topicId)!.add(lessonId);
  }

  const result = new Map<string, TopicProgress>();
  for (const topicId of rows.topicIds) {
    const lessons = lessonsOf.get(topicId) ?? new Set<string>();
    let completedLessons = 0;
    for (const lessonId of lessons) if (rows.completedLessonIds.has(lessonId)) completedLessons += 1;
    result.set(topicId, topicProgress({ practicePercent: practice.get(topicId), linkedLessons: lessons.size, completedLessons }));
  }
  return result;
}

/** Average topic percent of a module (0 when it has no topics). */
export function moduleProgressOf(topics: ReadonlyArray<TopicProgress>): number {
  if (!topics.length) return 0;
  return Math.round(topics.reduce((sum, topic) => sum + topic.percent, 0) / topics.length);
}

const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

type ReadError = { code?: string; message: string } | null;

/** lesson_topics rows; an empty list (and no log) while the table doesn't exist yet. */
export function linkRows(
  result: { data: unknown; error: ReadError },
  label = "TOPIC_PROGRESS",
): { lesson_id: string; topic_id: string }[] {
  if (result.error) {
    if (!MISSING_TABLE.has(result.error.code ?? "")) console.error(`[${label}] lesson topics:`, result.error.message);
    return [];
  }
  return (result.data as { lesson_id: string; topic_id: string }[] | null) ?? [];
}

/**
 * Reads what the rule needs for one learner and returns the progress of
 * each topic in `topicIds`. Uses the client it is given, so a learner's
 * own client only counts lessons that learner can see.
 */
export async function loadTopicProgress(
  db: SupabaseClient,
  userId: string,
  topicIds: string[],
): Promise<Map<string, TopicProgress>> {
  if (!topicIds.length) return new Map();

  const [practice, links] = await Promise.all([
    db.from("curriculum_topic_progress").select("topic_id, progress_percent").eq("user_id", userId).in("topic_id", topicIds),
    db.from("lesson_topics").select("lesson_id, topic_id").in("topic_id", topicIds),
  ]);

  if (practice.error) console.error("[TOPIC_PROGRESS] practice:", practice.error.message);
  const linkList = linkRows(links);
  const lessonIds = [...new Set(linkList.map((link) => String(link.lesson_id)))];

  let publishedLessonIds = new Set<string>();
  let completedLessonIds = new Set<string>();

  if (lessonIds.length) {
    const [published, done] = await Promise.all([
      db.from("lessons").select("id").in("id", lessonIds).eq("is_published", true),
      db.from("user_progress").select("lesson_id").eq("user_id", userId).eq("completed", true).in("lesson_id", lessonIds),
    ]);
    if (published.error) console.error("[TOPIC_PROGRESS] lessons:", published.error.message);
    if (done.error) console.error("[TOPIC_PROGRESS] lesson progress:", done.error.message);
    publishedLessonIds = new Set((published.data ?? []).map((row) => String(row.id)));
    completedLessonIds = new Set((done.data ?? []).map((row) => String(row.lesson_id)));
  }

  return combineTopicProgress({
    topicIds,
    practice: (practice.data ?? []) as { topic_id: string; progress_percent: number | null }[],
    links: linkList,
    publishedLessonIds,
    completedLessonIds,
  });
}
