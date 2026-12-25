import { queueAdminAlert } from "@/lib/admin-alerts";
import { ApiFailure, idField, limitRate, unwrap, withUser } from "@/lib/api-route";
import { findComment } from "@/lib/masterclass-comments-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

// POST: report someone else's comment. Three reports hide it until an admin looks.
export async function POST(_request: Request, { params }: Context) {
  return withUser("MASTERCLASS_COMMENTS", async (context) => {
    const comment = await findComment(context.admin, idField((await params).id));
    if (comment.user_id === context.user.id) throw new ApiFailure("You can delete your own comment instead.", 400);
    await limitRate(context, "masterclass_comment_report", 30, 3600);
    unwrap(await context.admin.rpc("report_masterclass_comment", { p_comment_id: comment.id, p_user_id: context.user.id }));
    queueAdminAlert("reports", { title: "Lecture comment reported", body: "A learner reported a Masterclass comment.", from: context.user.email, url: "/content/masterclass" });
    return { reported: true };
  });
}
