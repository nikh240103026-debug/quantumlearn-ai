import { ApiFailure, limitRate, readBody, withUser } from "@/lib/api-route";
import { gradeLab } from "@/lib/masterclass-grading";
import { lectureFrom, updateProgress } from "@/lib/masterclass-progress";
import { requireExtras } from "@/lib/masterclass-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

// POST { answer: "A" }: check the result the learner read off the Lab.
export async function POST(request: Request, { params }: Context) {
  return withUser("MASTERCLASS_LAB", async (context) => {
    const { lecture } = lectureFrom((await params).code);
    await requireExtras(context.user.id, lecture.code);
    const { answer } = await readBody(request);

    const graded = gradeLab(lecture.code, answer);
    if (!graded) throw new ApiFailure("This lecture has no lab exercise yet.", 404);
    await limitRate(context, `masterclass_lab_${lecture.code}`, 5, 3600);

    await updateProgress(context.user.id, lecture.code, (saved) => ({
      lab_attempts: (saved?.lab_attempts ?? 0) + 1,
      lab_passed_at: saved?.lab_passed_at ?? (graded.right ? new Date().toISOString() : null),
    }));
    return graded;
  });
}
