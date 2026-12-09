import { ApiFailure, readBody, unwrap, withUser, type ApiContext } from "@/lib/api-route";
import { getLessonQuiz, gradeLessonQuiz } from "@/lib/lesson-quiz";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

async function findLesson({ supabase }: ApiContext, slug: string) {
  const lesson = unwrap(
    await supabase.from("lessons").select("id").eq("slug", slug).eq("is_published", true).maybeSingle(),
  );
  if (!lesson) throw new ApiFailure("Lesson not found.", 404);
  return lesson.id as string;
}

// GET: the questions, without answers.
export async function GET(_request: Request, { params }: Context) {
  return withUser("LESSON_QUIZ", async (context) => {
    const { slug } = await params;
    await findLesson(context, slug);
    return { questions: getLessonQuiz(slug).map(({ id, question, options }) => ({ id, question, options })) };
  }, { allowDuringMaintenance: true });
}

// POST { answers: { [questionId]: "A" } }: grade, explain and remember the score.
export async function POST(request: Request, { params }: Context) {
  return withUser("LESSON_QUIZ", async (context) => {
    const { slug } = await params;
    const lessonId = await findLesson(context, slug);
    const { answers } = await readBody(request);
    if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new ApiFailure("Invalid answers.", 400);

    const graded = gradeLessonQuiz(slug, answers as Record<string, unknown>);
    if (!graded.total) throw new ApiFailure("This lesson has no quiz.", 404);

    // Saving the score is optional: the learner still gets the explanations.
    const { data: previous, error } = await context.admin
      .from("lesson_quiz_results")
      .select("best_correct, attempts")
      .eq("user_id", context.user.id)
      .eq("lesson_id", lessonId)
      .maybeSingle();

    const save = error
      ? { error }
      : await context.admin.from("lesson_quiz_results").upsert({
          user_id: context.user.id,
          lesson_id: lessonId,
          correct: graded.score,
          total: graded.total,
          best_correct: Math.max(graded.score, previous?.best_correct ?? 0),
          attempts: (previous?.attempts ?? 0) + 1,
          updated_at: new Date().toISOString(),
        });
    if (save.error) console.error("[LESSON_QUIZ] save:", save.error);

    return graded;
  });
}
