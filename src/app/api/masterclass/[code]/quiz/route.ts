import { ApiFailure, limitRate, readBody, withUser } from "@/lib/api-route";
import { getQuiz, gradeQuiz } from "@/lib/masterclass-grading";
import { lectureFrom, updateProgress } from "@/lib/masterclass-progress";
import { requireExtras } from "@/lib/masterclass-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

// GET: the questions, without answers.
export async function GET(_request: Request, { params }: Context) {
  return withUser("MASTERCLASS_QUIZ", async ({ user }) => {
    const { lecture } = lectureFrom((await params).code);
    await requireExtras(user.id, lecture.code);
    return { questions: getQuiz(lecture.code) };
  }, { allowDuringMaintenance: true });
}

// POST { answers: { [questionId]: "A" } }: grade and remember the best score.
export async function POST(request: Request, { params }: Context) {
  return withUser("MASTERCLASS_QUIZ", async (context) => {
    const { lecture } = lectureFrom((await params).code);
    await requireExtras(context.user.id, lecture.code);
    const { answers } = await readBody(request);
    if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new ApiFailure("Invalid answers.", 400);

    const graded = gradeQuiz(lecture.code, answers as Record<string, unknown>);
    if (!graded.total) throw new ApiFailure("This lecture has no quiz yet.", 404);
    // Enough to learn from mistakes, too few to guess the key quickly.
    await limitRate(context, `masterclass_quiz_${lecture.code}`, 5, 3600);

    await updateProgress(context.user.id, lecture.code, (saved) => ({
      quiz_best: Math.max(graded.score, saved?.quiz_best ?? 0),
      quiz_total: graded.total,
      quiz_attempts: (saved?.quiz_attempts ?? 0) + 1,
      quiz_passed_at: saved?.quiz_passed_at ?? (graded.passed ? new Date().toISOString() : null),
    }));
    return graded;
  });
}
