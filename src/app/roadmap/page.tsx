import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChapterVideos } from "@/components/learning/ChapterVideos";
import { MasterclassPlates } from "@/components/learning/MasterclassPlates";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  getCurriculumOverview,
  type CurriculumOverviewModule,
} from "@/lib/curriculum/curriculum-recommendation-service";
import {
  ArrowRight,
  Atom,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Circle,
  Cpu,
  FlaskConical,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";

type Lesson = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  order_index: number;
  duration_minutes: number | null;
};

type ProgressRow = {
  lesson_id: string;
  progress: number | null;
  completed: boolean;
};

type CurriculumModule = {
  id: string;
  module_number: number;
  slug: string;
  title: string;
  description: string | null;
  weight: number;
};

type CurriculumTopic = {
  id: string;
  title: string;
  description: string | null;
  module_id: string;
  order_index: number;
};

/** One icon per curriculum module, in module order. */
const MODULE_ICONS = [Atom, Brain, Cpu, Zap, Sparkles, FlaskConical];

function moduleIcon(moduleNumber: number) {
  return MODULE_ICONS[(moduleNumber - 1) % MODULE_ICONS.length] ?? Atom;
}

/** A module is done when every one of its topics is completed. */
function isModuleDone(module: CurriculumOverviewModule): boolean {
  return module.totalTopics > 0 && module.completedTopics === module.totalTopics;
}

function getDisplayName(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): string {
  const metadata = user.user_metadata ?? {};

  const candidates = [
    metadata.full_name,
    metadata.name,
    metadata.display_name,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  if (user.email) {
    return user.email.split("@")[0];
  }

  return "Learner";
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return "QL";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getProgressLabel(progress: number): string {
  if (progress <= 0) {
    return "Not started";
  }

  if (progress >= 100) {
    return "Roadmap complete";
  }

  return `${progress}% complete`;
}

export const metadata: Metadata = {
  title: "Learning roadmap",
  description: "Your path through the quantum computing curriculum, with progress, chapter videos and what to study next.",
  robots: { index: false },
};

export default async function RoadmapPage() {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Visitors see the public course and lesson list, with a sign-up prompt.
  if (!user) {
    redirect("/lessons?from=roadmap");
  }

  const displayName = getDisplayName(user);
  const initials = getInitials(displayName);

  // ------------------------------------------------------------
  // CURRENT PUBLISHED COURSE
  // ------------------------------------------------------------

  const { data: course } = await supabase
    .from("courses")
    .select("id, title, description, level")
    .eq("slug", "quantum-computing-fundamentals")
    .eq("is_published", true)
    .maybeSingle();

  // ------------------------------------------------------------
  // PUBLISHED LESSONS
  // ------------------------------------------------------------

  let lessons: Lesson[] = [];

  if (course?.id) {
    const { data } = await supabase
      .from("lessons")
      .select(
        "id, title, slug, description, order_index, duration_minutes",
      )
      .eq("course_id", course.id)
      .eq("is_published", true)
      .order("order_index", {
        ascending: true,
      });

    lessons = (data ?? []) as Lesson[];
  }

  // ------------------------------------------------------------
  // USER PROGRESS
  // ------------------------------------------------------------

  let progressRows: ProgressRow[] = [];

  if (course?.id) {
    const { data } = await supabase
      .from("user_progress")
      .select("lesson_id, progress, completed")
      .eq("user_id", user.id)
      .eq("course_id", course.id);

    progressRows = (data ?? []) as ProgressRow[];
  }

  // ------------------------------------------------------------
  // REAL COURSE PROGRESS
  // ------------------------------------------------------------

  const totalLessons = lessons.length;

  // Only completions of currently published lessons count (rows for
  // unpublished lessons inflated the count beyond the total).
  const publishedLessonIds = new Set(
    lessons.map((lesson) => lesson.id),
  );

  const completedLessons = new Set(
    progressRows
      .filter(
        (item) =>
          item.completed &&
          publishedLessonIds.has(item.lesson_id),
      )
      .map((item) => item.lesson_id),
  ).size;

  const overallProgress =
    totalLessons > 0
      ? Math.min(
          100,
          Math.round((completedLessons / totalLessons) * 100),
        )
      : 0;

  // ------------------------------------------------------------
  // NEXT REAL LESSON
  // ------------------------------------------------------------

  const nextLesson =
    lessons.find((lesson) => {
      const progress = progressRows.find(
        (item) => item.lesson_id === lesson.id,
      );

      return !progress?.completed;
    }) ?? null;

  // ------------------------------------------------------------
  // REAL CURRICULUM PROGRESS
  // ------------------------------------------------------------

  let curriculumOverallProgress = 0;
  let curriculumModules: CurriculumOverviewModule[] = [];
  let recommendedTopic: CurriculumTopic | null = null;
  let recommendedModule: CurriculumModule | null = null;

  try {
    // Modules, topics and progress in one pass. Topic progress counts
    // finished lessons as well as practice (lib/curriculum/topic-progress).
    const overview = await getCurriculumOverview();

    curriculumOverallProgress = overview?.overallProgress ?? 0;
    curriculumModules = overview?.modules ?? [];

    const { data: recommendation } = await supabase
      .from("curriculum_recommendations")
      .select("topic_id, module_id")
      .eq("user_id", user.id)
      .eq("recommendation_type", "next_topic")
      .eq("is_completed", false)
      .order("priority", {
        ascending: false,
      })
      .order("created_at", {
        ascending: false,
      })
      .limit(1)
      .maybeSingle();

    const topics = curriculumModules.flatMap(
      (module) => module.topics,
    );

    if (recommendation?.topic_id) {
      recommendedTopic =
        topics.find(
          (topic) => topic.id === recommendation.topic_id,
        ) ?? null;
    }

    if (recommendation?.module_id) {
      recommendedModule =
        curriculumModules.find(
          (module) => module.id === recommendation.module_id,
        ) ?? null;
    }

    // Fallback: the first topic, in module order, that isn't completed.
    if (!recommendedTopic) {
      for (const curriculumModule of curriculumModules) {
        const incompleteTopic = curriculumModule.topics.find(
          (topic) => !topic.progress.completed,
        );

        if (incompleteTopic) {
          recommendedTopic = incompleteTopic;
          recommendedModule = curriculumModule;
          break;
        }
      }
    }

    if (
      recommendedTopic &&
      !recommendedModule
    ) {
      recommendedModule =
        curriculumModules.find(
          (module) =>
            module.id === recommendedTopic?.module_id,
        ) ?? null;
    }
  } catch {
    curriculumOverallProgress = 0;
    curriculumModules = [];
    recommendedTopic = null;
    recommendedModule = null;
  }

  // ------------------------------------------------------------
  // CURRENT MODULE: the recommended one, else the first not done
  // ------------------------------------------------------------

  const focusModule =
    curriculumModules.find(
      (module) => module.id === recommendedModule?.id,
    ) ??
    curriculumModules.find((module) => !isModuleDone(module)) ??
    null;

  const curriculumDone =
    curriculumModules.length > 0 &&
    curriculumModules.every(isModuleDone);

  const practiceHrefFor = (module: CurriculumOverviewModule) =>
    recommendedTopic && recommendedTopic.module_id === module.id
      ? `/practice?topicId=${encodeURIComponent(recommendedTopic.id)}&moduleId=${encodeURIComponent(module.id)}`
      : `/practice?moduleId=${encodeURIComponent(module.id)}`;

  const remainingLessons = Math.max(
    0,
    totalLessons - completedLessons,
  );

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      {/* ========================================================
          HERO
      ======================================================== */}

      <section className="relative overflow-hidden border-b border-slate-800">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 h-96 w-96 -translate-x-1/2 rounded-full bg-blue-600/10 blur-3xl" />
          <div className="absolute right-0 top-40 h-72 w-72 rounded-full bg-purple-600/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-300">
                <Sparkles size={14} />
                Personalized Learning Roadmap
              </div>

              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
                Your Quantum Learning Journey
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base">
                Follow a structured path from mathematical
                foundations to advanced quantum computing.
                Learn the theory, build circuits, practice
                concepts, and use AI to strengthen your
                understanding.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={
                    nextLesson
                      ? `/learn/${encodeURIComponent(
                          nextLesson.slug,
                        )}`
                      : "/learn"
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
                >
                  {overallProgress >= 100
                    ? "Review Learning"
                    : "Continue Learning"}
                  <ArrowRight size={16} />
                </Link>

                <Link
                  href={`/ai-tutor?topic=${encodeURIComponent(
                    focusModule?.title ?? "Quantum computing",
                  )}&source=roadmap`}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                >
                  <Brain size={16} />
                  Ask AI Tutor
                </Link>
              </div>
            </div>

            <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl backdrop-blur">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-sm font-bold">
                  {initials}
                </div>

                <div className="min-w-0">
                  <p className="text-xs text-slate-400">
                    Learning as
                  </p>

                  <p className="truncate font-semibold text-white">
                    {displayName}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-end justify-between">
                <div>
                  <p className="text-xs text-slate-400">
                    Overall course progress
                  </p>

                  <p className="mt-1 text-3xl font-bold">
                    {overallProgress}%
                  </p>
                </div>

                <p className="text-xs text-slate-400">
                  {completedLessons}/{totalLessons} lessons
                </p>
              </div>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all"
                  style={{
                    width: `${overallProgress}%`,
                  }}
                />
              </div>

              <p className="mt-3 text-xs text-slate-400">
                {getProgressLabel(overallProgress)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          CURRICULUM SUMMARY
      ======================================================== */}

      <section className="border-b border-slate-800 bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
                <Atom size={14} />
                Structured Quantum Curriculum
              </div>

              <h2 className="mt-2 text-2xl font-bold text-white">
                Your Curriculum Progress
              </h2>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                Track progress across the six major curriculum
                modules using topic mastery and learning
                activity.
              </p>
            </div>

            <div className="shrink-0 rounded-xl bg-blue-500/5 px-4 py-3">
              <p className="text-xs text-slate-400">
                Overall curriculum
              </p>

              <p className="mt-1 text-2xl font-bold text-white">
                {curriculumOverallProgress}%
              </p>
            </div>
          </div>

          {curriculumModules.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {curriculumModules.map((module) => {
                const isComplete =
                  isModuleDone(module);

                const isCurrent =
                  recommendedModule?.id === module.id;

                return (
                  <article
                    key={module.id}
                    className={`rounded-2xl border p-5 transition ${
                      isCurrent
                        ? "border-transparent bg-blue-500/5"
                        : isComplete
                          ? "border-transparent bg-slate-900/70"
                          : "border-slate-800 bg-slate-900/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Module {module.module_number}
                          </span>

                          {isComplete && (
                            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                              Completed
                            </span>
                          )}

                          {isCurrent &&
                            !isComplete && (
                              <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                                Current
                              </span>
                            )}
                        </div>

                        <h3 className="mt-2 text-base font-semibold text-white">
                          {module.title}
                        </h3>
                      </div>

                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          isComplete
                            ? "bg-emerald-500/10 text-emerald-400"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {isComplete ? (
                          <CheckCircle2 size={18} />
                        ) : (
                          <BookOpen size={18} />
                        )}
                      </div>
                    </div>

                    {module.description && (
                      <p className="mt-3 line-clamp-2 text-xs leading-5 text-slate-400">
                        {module.description}
                      </p>
                    )}

                    <div className="mt-5 flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        {module.completedTopics}/
                        {module.totalTopics} topics
                      </span>

                      <span className="font-semibold text-slate-300">
                        {module.progress}%
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isComplete
                            ? "bg-emerald-500"
                            : "bg-blue-500"
                        }`}
                        style={{
                          width: `${module.progress}%`,
                        }}
                      />
                    </div>

                    {!isComplete && (
                      <Link
                        href={
                          recommendedTopic &&
                          recommendedModule?.id === module.id
                            ? `/practice?topicId=${encodeURIComponent(
                                recommendedTopic.id,
                              )}&moduleId=${encodeURIComponent(
                                module.id,
                              )}`
                            : `/practice?moduleId=${encodeURIComponent(
                                module.id,
                              )}`
                        }
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 transition hover:text-blue-200"
                      >
                        Continue module
                        <ChevronRight size={13} />
                      </Link>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 text-center">
              <p className="text-sm text-slate-400">
                Curriculum progress is temporarily unavailable.
              </p>
            </div>
          )}
        </div>
      </section>

      <ChapterVideos lessons={lessons} />
      <MasterclassPlates userId={user.id} />

      {/* ========================================================
          RECOMMENDED NEXT TOPIC
      ======================================================== */}

      {recommendedTopic && (
        <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-gradient-to-br from-purple-500/10 via-slate-900 to-slate-900 p-5 sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-300">
                  <Sparkles size={23} />
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-purple-300">
                    Recommended next topic
                  </p>

                  <h2 className="mt-1 text-lg font-semibold text-white">
                    {recommendedTopic.title}
                  </h2>

                  {recommendedModule && (
                    <p className="mt-1 text-xs text-slate-400">
                      Module {recommendedModule.module_number}:{" "}
                      {recommendedModule.title}
                    </p>
                  )}

                  {recommendedTopic.description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                      {recommendedTopic.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <Link
                  href={`/practice?topicId=${encodeURIComponent(
                    recommendedTopic.id,
                  )}&moduleId=${encodeURIComponent(
                    recommendedTopic.module_id,
                  )}`}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
                >
                  Practice Topic
                  <ArrowRight size={14} />
                </Link>

                <Link
                  href={`/ai-tutor?topic=${encodeURIComponent(
                    recommendedTopic.title,
                  )}&source=roadmap`}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
                >
                  <Brain size={14} />
                  Ask AI Tutor
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ========================================================
          PROGRESS SUMMARY
      ======================================================== */}

      <section className="border-b border-slate-800 bg-slate-950">
        <div className="mx-auto mt-8 grid max-w-7xl grid-cols-2 sm:grid-cols-4">
          <div className="bg-slate-950 px-5 py-6">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <BookOpen size={14} />
              Lessons
            </div>

            <p className="mt-2 text-2xl font-bold">
              {completedLessons}
              <span className="text-sm font-normal text-slate-400">
                /{totalLessons}
              </span>
            </p>

            <p className="mt-1 text-xs text-slate-400">
              completed
            </p>
          </div>

          <div className="bg-slate-950 px-5 py-6">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Target size={14} />
              Current module
            </div>

            <p className="mt-2 text-2xl font-bold">
              {focusModule ? focusModule.module_number : "—"}
              <span className="text-sm font-normal text-slate-400">
                /{curriculumModules.length || "—"}
              </span>
            </p>

            <p className="mt-1 truncate text-xs text-slate-400">
              {curriculumDone ? "All modules done" : (focusModule?.title ?? "Not available")}
            </p>
          </div>

          <div className="bg-slate-950 px-5 py-6">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Zap size={14} />
              Curriculum
            </div>

            <p className="mt-2 text-2xl font-bold">
              {curriculumOverallProgress}%
            </p>

            <p className="mt-1 text-xs text-slate-400">
              topic mastery
            </p>
          </div>

          <div className="bg-slate-950 px-5 py-6">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <Trophy size={14} />
              Remaining
            </div>

            <p className="mt-2 text-2xl font-bold">
              {remainingLessons}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              lessons to complete
            </p>
          </div>
        </div>
      </section>

      {/* ========================================================
          CURRENT FOCUS
      ======================================================== */}

      {focusModule && (
        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-gradient-to-br from-blue-500/10 via-slate-900 to-slate-900 p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-300">
                  {(() => {
                    const FocusIcon = moduleIcon(focusModule.module_number);
                    return <FocusIcon size={24} />;
                  })()}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                      Current focus
                    </span>

                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                      Module {focusModule.module_number}
                    </span>
                  </div>

                  <h2 className="mt-1 text-lg font-semibold text-white">
                    {focusModule.title}
                  </h2>

                  {focusModule.description && (
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-400">
                      {focusModule.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <Link
                  href={practiceHrefFor(focusModule)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                >
                  <Target size={14} />
                  Practice
                </Link>

                <Link
                  href={`/ai-tutor?topic=${encodeURIComponent(
                    focusModule.title,
                  )}&source=roadmap`}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200"
                >
                  <Brain size={14} />
                  Learn with AI
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ========================================================
          THE PATH: every module and its topics
      ======================================================== */}

      {curriculumModules.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-white">
              Quantum Computing Roadmap
            </h2>

            <p className="mt-2 text-sm text-slate-400">
              Every module and its topics, from fundamentals to
              advanced quantum computing. A topic is complete when
              its lessons are done and your practice reaches 80%.
            </p>
          </div>

          <div className="relative">
            <div className="absolute bottom-0 left-[23px] top-0 hidden w-px bg-slate-800 sm:block" />

            <ol className="space-y-5">
              {curriculumModules.map((module) => {
                const ModuleIcon = moduleIcon(module.module_number);
                const isCompleted = isModuleDone(module);
                const isCurrent = !isCompleted && module.id === focusModule?.id;

                return (
                  <li
                    key={module.id}
                    className="relative sm:pl-16"
                  >
                    <div
                      className={`absolute left-0 top-6 hidden h-12 w-12 items-center justify-center rounded-full sm:flex ${
                        isCompleted
                          ? "bg-emerald-500/10 text-emerald-400"
                          : isCurrent
                            ? "bg-blue-500/15 text-blue-300 shadow-lg shadow-blue-500/10"
                            : "bg-slate-900 text-slate-400"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 size={21} />
                      ) : (
                        <ModuleIcon size={21} />
                      )}
                    </div>

                    <article
                      className={`overflow-hidden rounded-2xl transition ${
                        isCurrent
                          ? "bg-slate-900 shadow-xl shadow-blue-950/20"
                          : "bg-slate-900/60"
                      }`}
                    >
                      <div className="flex flex-col gap-4 p-5 sm:p-6">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs font-bold ${
                                isCompleted
                                  ? "text-emerald-400"
                                  : isCurrent
                                    ? "text-blue-300"
                                    : "text-slate-400"
                              }`}
                            >
                              Module {module.module_number}
                            </span>

                            {isCompleted && (
                              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                                Completed
                              </span>
                            )}

                            {isCurrent && (
                              <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                                Current module
                              </span>
                            )}

                            <span className="text-[11px] text-slate-400">
                              {module.completedTopics}/{module.totalTopics} topics · {module.progress}%
                            </span>
                          </div>

                          <h3 className="mt-1 text-lg font-semibold text-white">
                            {module.title}
                          </h3>

                          {module.description && (
                            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
                              {module.description}
                            </p>
                          )}
                        </div>

                        <ul className="flex flex-wrap gap-2">
                          {module.topics.map((topic) => {
                            const recommended = topic.id === recommendedTopic?.id;
                            return (
                              <li key={topic.id}>
                                <Link
                                  href={`/practice?topicId=${encodeURIComponent(topic.id)}&moduleId=${encodeURIComponent(module.id)}`}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] transition ${
                                    topic.progress.completed
                                      ? "bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                                      : recommended
                                        ? "bg-blue-500/15 text-blue-200 hover:bg-blue-500/20"
                                        : "bg-slate-950/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                                  }`}
                                >
                                  {topic.progress.completed && <CheckCircle2 size={12} aria-hidden />}
                                  {topic.title}
                                  {!topic.progress.completed && topic.progress.percent > 0 && (
                                    <span className="tabular-nums opacity-80">{topic.progress.percent}%</span>
                                  )}
                                  {topic.progress.completed && <span className="sr-only">(completed)</span>}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>

                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={practiceHrefFor(module)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700"
                          >
                            Practice
                            <ChevronRight size={13} />
                          </Link>

                          <Link
                            href={`/ai-tutor?topic=${encodeURIComponent(
                              module.title,
                            )}&source=roadmap`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-700"
                          >
                            AI Tutor
                            <ChevronRight size={13} />
                          </Link>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}

      {/* ========================================================
          CONTINUE LEARNING
      ======================================================== */}

      {nextLesson && (
        <section className="border-t border-slate-800 bg-slate-900/40">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-slate-950 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-950">
                  <BookOpen size={20} />
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                    Up next
                  </p>

                  <h2 className="mt-1 text-lg font-semibold text-white">
                    {nextLesson.title}
                  </h2>

                  {nextLesson.description && (
                    <p className="mt-1 max-w-2xl text-sm text-slate-400">
                      {nextLesson.description}
                    </p>
                  )}

                  {nextLesson.duration_minutes && (
                    <p className="mt-2 text-xs text-slate-400">
                      {nextLesson.duration_minutes} min
                    </p>
                  )}
                </div>
              </div>

              <Link
                href={`/learn/${encodeURIComponent(
                  nextLesson.slug,
                )}`}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
              >
                Continue
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ========================================================
          COURSE EMPTY STATE
      ======================================================== */}

      {!course && (
        <section className="mx-auto max-w-3xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6 text-center">
            <Circle
              className="mx-auto text-amber-400"
              size={28}
            />

            <h2 className="mt-3 text-lg font-semibold text-white">
              Course content is not available yet
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              The roadmap is ready, but the published Quantum
              Computing Fundamentals course could not be found.
            </p>

            <Link
              href="/learn"
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
            >
              Open Learn
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      )}

      {/* ========================================================
          FOOTER CTA
      ======================================================== */}

      <section className="border-t border-slate-800">
        <div className="mx-auto max-w-4xl px-4 py-14 text-center sm:px-6 lg:px-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-300">
            <Atom size={24} />
          </div>

          <h2 className="mt-5 text-2xl font-bold text-white sm:text-3xl">
            Build your quantum foundation.
          </h2>

          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-400">
            Learn the mathematics, understand the physics,
            build circuits, run experiments, practice your
            concepts, and use AI Tutor whenever you get stuck.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={
                nextLesson
                  ? `/learn/${encodeURIComponent(
                      nextLesson.slug,
                    )}`
                  : "/learn"
              }
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-slate-200"
            >
              Start Learning
              <ArrowRight size={16} />
            </Link>

            <Link
              href="/quantum-lab"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
            >
              <FlaskConical size={16} />
              Open Quantum Lab
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}