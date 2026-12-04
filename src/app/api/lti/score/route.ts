import { ApiFailure, limitRate, readBody, unwrap, withUser } from "@/lib/api-route";
import { LtiError, sendScore } from "@/lib/lti";
import { getLaunch } from "@/lib/lti-launch";

export const dynamic = "force-dynamic";

// POST { id }: send my result to the college's gradebook.
export async function POST(request: Request) {
  return withUser("LTI_SCORE", async (context) => {
    const { admin, user } = context;
    const launch = await getLaunch(context, (await readBody(request)).id);
    if (launch.user_id !== user.id || !launch.lineitem) throw new ApiFailure("Your college doesn't take a score for this.", 400);
    await limitRate(context, "lti_score", 20, 3600);

    const assessment = /^\/practice\/assessment\/(.+)$/.exec(launch.target)?.[1];
    const slug = /^\/learn\/(.+)$/.exec(launch.target)?.[1];
    let percent: number | null = null;

    if (assessment) {
      const best = unwrap(
        await admin.from("assessment_attempts").select("percentage").eq("user_id", user.id).eq("assessment_id", assessment).order("percentage", { ascending: false }).limit(1).maybeSingle(),
      );
      if (best) percent = Math.min(100, Math.max(0, Number(best.percentage)));
    } else if (slug) {
      const lesson = unwrap(await admin.from("lessons").select("id").eq("slug", slug).maybeSingle());
      const done = lesson && unwrap(
        await admin.from("user_progress").select("lesson_id").eq("user_id", user.id).eq("lesson_id", lesson.id).eq("completed", true).maybeSingle(),
      );
      if (done) percent = 100;
    }
    if (percent === null) throw new ApiFailure("Finish this first, then send your score.", 400);

    try {
      await sendScore(launch.platform, launch.lineitem, launch.sub, percent);
    } catch (error) {
      console.error("[LTI_SCORE]", error instanceof LtiError ? error.message : error);
      throw new ApiFailure("Your college's site didn't accept the score. Please try again later.", 502);
    }
    return { percent };
  });
}
