import { withUser } from "@/lib/api-route";
import { lectureFrom, updateProgress } from "@/lib/masterclass-progress";
import { canUseExtras } from "@/lib/masterclass-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

// POST: the learner watched the lecture to the end (sent by the player).
export async function POST(_request: Request, { params }: Context) {
  return withUser("MASTERCLASS_WATCHED", async ({ user }) => {
    const { lecture } = lectureFrom((await params).code);
    // Progress is one of the pass extras; without it there's nothing to keep.
    if (!(await canUseExtras(user.id, lecture.code))) return { saved: false };
    await updateProgress(user.id, lecture.code, (saved) => ({ watched_at: saved?.watched_at ?? new Date().toISOString() }));
    return { saved: true };
  });
}
