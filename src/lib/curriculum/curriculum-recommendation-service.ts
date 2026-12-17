import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  loadTopicProgress,
  moduleProgressOf,
  type TopicProgress,
} from "@/lib/curriculum/topic-progress";

export type CurriculumRecommendationResult = {
  moduleId: string;
  topicId: string;
  moduleProgress: number;
  overallProgress: number;
  reason: string;
  priority: number;
};

type RecommendationInput = {
  topicId: string;
  moduleId?: string | null;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export async function getCurriculumProgress(
  moduleId: string,
) {
  const supabase = await createSupabaseServerClient();

  const { data: topics, error: topicsError } = await supabase
    .from("curriculum_topics")
    .select("id, module_id, order_index")
    .eq("module_id", moduleId)
    .eq("is_published", true)
    .order("order_index", { ascending: true });

  if (topicsError || !topics?.length) {
    if (topicsError) {
      console.error(
        "Curriculum module topics lookup error:",
        topicsError,
      );
    }

    return {
      moduleProgress: 0,
      topicCount: 0,
      completedTopics: 0,
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      moduleProgress: 0,
      topicCount: topics.length,
      completedTopics: 0,
    };
  }

  // Lessons and practice, by the one topic-progress rule.
  const progress = await loadTopicProgress(
    supabase,
    user.id,
    topics.map((topic) => topic.id),
  );

  const topicProgress = topics.map(
    (topic) => progress.get(topic.id)!,
  );

  return {
    moduleProgress: moduleProgressOf(topicProgress),
    topicCount: topics.length,
    completedTopics: topicProgress.filter(
      (topic) => topic.completed,
    ).length,
  };
}

export type CurriculumOverviewTopic = {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  order_index: number;
  progress: TopicProgress;
};

export type CurriculumOverviewModule = {
  id: string;
  module_number: number;
  slug: string;
  title: string;
  description: string | null;
  weight: number;
  progress: number;
  completedTopics: number;
  totalTopics: number;
  topics: CurriculumOverviewTopic[];
};

/**
 * Every published module with its topics and the signed-in learner's
 * progress, in one pass (one sign-in check, a handful of queries). Null
 * when nobody is signed in or the modules can't be read.
 */
export async function getCurriculumOverview(): Promise<{
  modules: CurriculumOverviewModule[];
  overallProgress: number;
} | null> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [modulesResult, topicsResult] = await Promise.all([
    supabase
      .from("curriculum_modules")
      .select("id, module_number, slug, title, description, weight")
      .eq("is_published", true)
      .order("module_number", { ascending: true }),
    supabase
      .from("curriculum_topics")
      .select("id, module_id, title, description, order_index")
      .eq("is_published", true)
      .order("order_index", { ascending: true }),
  ]);

  if (modulesResult.error || topicsResult.error) {
    console.error(
      "Curriculum overview lookup error:",
      modulesResult.error ?? topicsResult.error,
    );

    return null;
  }

  const topics = topicsResult.data ?? [];

  const progress = await loadTopicProgress(
    supabase,
    user.id,
    topics.map((topic) => topic.id),
  );

  const modules = (modulesResult.data ?? []).map((module) => {
    const own = topics
      .filter((topic) => topic.module_id === module.id)
      .map((topic) => ({
        ...topic,
        progress: progress.get(topic.id)!,
      }));

    return {
      ...module,
      weight: Number(module.weight ?? 0),
      progress: moduleProgressOf(own.map((topic) => topic.progress)),
      completedTopics: own.filter((topic) => topic.progress.completed).length,
      totalTopics: own.length,
      topics: own,
    };
  });

  return {
    modules,
    overallProgress: weightedProgress(modules),
  };
}

/** Modules' progress weighted by their weight, 0-100. */
function weightedProgress(
  modules: ReadonlyArray<{ progress: number; weight: number }>,
): number {
  const totalWeight = modules.reduce(
    (sum, module) => sum + module.weight,
    0,
  );

  if (totalWeight <= 0) {
    return 0;
  }

  return Math.round(
    clamp(
      modules.reduce(
        (sum, module) => sum + module.progress * module.weight,
        0,
      ) / totalWeight,
      0,
      100,
    ),
  );
}

export async function getOverallCurriculumProgress() {
  return (await getCurriculumOverview())?.overallProgress ?? 0;
}

export async function createNextTopicRecommendation(
  input: RecommendationInput,
): Promise<CurriculumRecommendationResult | null> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const moduleId = input.moduleId;

  if (!moduleId) {
    return null;
  }

  const { data: topics, error: topicsError } =
    await supabase
      .from("curriculum_topics")
      .select(
        "id, module_id, title, order_index",
      )
      .eq("module_id", moduleId)
      .eq("is_published", true)
      .order("order_index", {
        ascending: true,
      });

  if (topicsError || !topics?.length) {
    if (topicsError) {
      console.error(
        "Next topic lookup error:",
        topicsError,
      );
    }

    return null;
  }

  // Lessons and practice, by the one topic-progress rule.
  const progressMap = await loadTopicProgress(
    supabase,
    user.id,
    topics.map((topic) => topic.id),
  );

  const isDone = (topicId: string) =>
    progressMap.get(topicId)?.completed ?? false;

  const percentOf = (topicId: string) =>
    progressMap.get(topicId)?.percent ?? 0;

  const currentIndex = topics.findIndex(
    (topic) => topic.id === input.topicId,
  );

  const topicsAfterCurrent =
    currentIndex >= 0
      ? topics.slice(currentIndex + 1)
      : topics;

  const nextIncomplete =
    topicsAfterCurrent.find(
      (topic) => !isDone(topic.id),
    ) ??
    topics.find(
      (topic) => !isDone(topic.id),
    );

  if (!nextIncomplete) {
    return null;
  }

  const currentProgress =
    percentOf(input.topicId);

  const currentDone = isDone(input.topicId);

  const nextProgress =
    percentOf(nextIncomplete.id);

  let reason =
    "Continue with the next topic in your learning path.";

  let priority = 50;

  if (currentDone) {
    reason =
      "You have made strong progress on the current topic. Continue to the next topic.";
    priority = 90;
  } else if (currentProgress >= 60) {
    reason =
      "Your current topic is progressing well. Strengthen it and continue with the next topic.";
    priority = 75;
  } else if (nextProgress === 0) {
    reason =
      "This topic has not been started yet and is the next recommended step.";
    priority = 80;
  }

  const now = new Date().toISOString();

  // Mark previous next-topic recommendations as completed.
  await supabase
    .from("curriculum_recommendations")
    .update({
      is_completed: true,
      updated_at: now,
    })
    .eq("user_id", user.id)
    .eq("recommendation_type", "next_topic")
    .eq("is_completed", false);

  const { data: recommendation, error: recommendationError } =
    await supabase
      .from("curriculum_recommendations")
      .insert({
        user_id: user.id,
        module_id: moduleId,
        topic_id: nextIncomplete.id,
        recommendation_type: "next_topic",
        reason,
        priority,
        is_completed: false,
        created_at: now,
        updated_at: now,
      })
      .select(
        "module_id, topic_id, reason, priority",
      )
      .single();

  if (recommendationError) {
    console.error(
      "Curriculum recommendation insert error:",
      recommendationError,
    );

    return null;
  }

  const moduleProgress =
    await getCurriculumProgress(moduleId);

  const overallProgress =
    await getOverallCurriculumProgress();

  return {
    moduleId:
      recommendation.module_id ?? moduleId,
    topicId:
      recommendation.topic_id ??
      nextIncomplete.id,
    moduleProgress:
      moduleProgress.moduleProgress,
    overallProgress,
    reason:
      recommendation.reason ?? reason,
    priority:
      recommendation.priority ?? priority,
  };
}