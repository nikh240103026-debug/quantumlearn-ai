import { curriculumModules, curriculumTopics } from "@/data/quantumCurriculum";

/*
 * Where the practice form opens.
 *
 * Learners see one syllabus: the curriculum modules and their topics. The
 * old chapter numbers are internal now. practice_questions keeps its
 * chapter columns and /api/practice/questions keeps ?chapterNumber= (the
 * phone app still uses it), but on the website an old ?chapterNumber= link
 * opens the module that chapter's questions belong to.
 */

export const DEFAULT_PRACTICE_MODULE = "module-1";

/**
 * Chapter number -> module, worked out from the question bank: for each
 * chapter_number, the module that most of its topic-linked questions belong
 * to. Chapter 2 (classical physics) has no linked questions, so it opens
 * the default module, like any number not listed here.
 */
export const CHAPTER_MODULES: Readonly<Record<number, string>> = {
  1: "module-1",
  3: "module-1",
  4: "module-5",
  5: "module-2",
  6: "module-2",
  7: "module-2",
  8: "module-5",
  9: "module-5",
  10: "module-6",
};

/** The module an old chapter number opens. Never fails: unknown values open Module 1. */
export function moduleForChapter(chapter: unknown): string {
  const number = typeof chapter === "number" ? chapter : Number(String(chapter ?? "").trim());
  return (Number.isInteger(number) && CHAPTER_MODULES[number]) || DEFAULT_PRACTICE_MODULE;
}

/**
 * The module a database topic id belongs to. Database topic ids are the
 * curriculum ids with a "topic-" prefix ("topic-grover" is "grover").
 */
export function moduleOfTopic(topicId: string): string | undefined {
  const id = topicId.startsWith("topic-") ? topicId.slice("topic-".length) : topicId;
  return curriculumTopics.find((topic) => topic.id === id)?.moduleId;
}

/** "Module 3", for when the module list from the database hasn't loaded. */
export function moduleLabel(moduleId: string): string {
  const number =
    curriculumModules.find((module) => module.id === moduleId)?.moduleNumber ??
    Number(/^module-(\d+)$/.exec(moduleId)?.[1]);
  return Number.isInteger(number) && number > 0 ? `Module ${number}` : "Module";
}

/**
 * The name of a module or topic from the curriculum data, for the moment
 * before the list from the database has loaded.
 */
export function scopeTitle(scope: PracticeScope): string {
  if (scope.topicId) {
    const id = scope.topicId.startsWith("topic-") ? scope.topicId.slice("topic-".length) : scope.topicId;
    const topic = curriculumTopics.find((item) => item.id === id);
    if (topic) return topic.title;
  }
  return curriculumModules.find((module) => module.id === scope.moduleId)?.title ?? moduleLabel(scope.moduleId);
}

export type PracticeScope = {
  moduleId: string;
  /** Undefined means "All topics" in the module. */
  topicId?: string;
};

type ScopeInput = {
  topicId?: string | null;
  moduleId?: string | null;
  chapterNumber?: string | number | null;
  recommendedTopicId?: string | null;
  recommendedModuleId?: string | null;
};

function clean(value: string | null | undefined): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * The topic or module the form starts on, in this order: a topic or module
 * in the link, an old chapter link (its module), the learner's recommended
 * topic, and otherwise Module 1 with all topics.
 */
export function initialPracticeScope(input: ScopeInput): PracticeScope {
  const topicId = clean(input.topicId);
  const moduleId = clean(input.moduleId);

  if (topicId) return { topicId, moduleId: moduleId ?? moduleOfTopic(topicId) ?? DEFAULT_PRACTICE_MODULE };
  if (moduleId) return { moduleId };

  const chapter = input.chapterNumber;
  if (chapter !== null && chapter !== undefined && String(chapter).trim() !== "") {
    return { moduleId: moduleForChapter(chapter) };
  }

  const recommendedTopicId = clean(input.recommendedTopicId);
  if (recommendedTopicId) {
    return {
      topicId: recommendedTopicId,
      moduleId: clean(input.recommendedModuleId) ?? moduleOfTopic(recommendedTopicId) ?? DEFAULT_PRACTICE_MODULE,
    };
  }

  return { moduleId: DEFAULT_PRACTICE_MODULE };
}
