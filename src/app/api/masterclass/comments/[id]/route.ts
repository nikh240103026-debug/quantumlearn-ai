import { ApiFailure, idField, readBody, unwrap, withUser } from "@/lib/api-route";
import { findComment, isTeam } from "@/lib/masterclass-comments-server";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

// PATCH { resolved }: the doubt's author or the team marks it answered (or not).
export async function PATCH(request: Request, { params }: Context) {
  return withUser("MASTERCLASS_COMMENTS", async ({ user, role, admin: db }) => {
    const comment = await findComment(db, idField((await params).id));
    if (comment.user_id !== user.id && !isTeam(role)) throw new ApiFailure("Only its author or the team can do this.", 403);
    if (comment.kind !== "doubt") throw new ApiFailure("Only doubts can be marked answered.", 400);
    const { resolved } = await readBody(request);
    unwrap(
      await db
        .from("masterclass_comments")
        .update({ resolved_at: resolved === false ? null : new Date().toISOString() })
        .eq("id", comment.id),
    );
    return { resolved: resolved !== false };
  });
}

// DELETE: its author or the team removes a comment, with its replies.
export async function DELETE(_request: Request, { params }: Context) {
  return withUser("MASTERCLASS_COMMENTS", async ({ user, role, admin: db }) => {
    const comment = await findComment(db, idField((await params).id));
    if (comment.user_id !== user.id && !isTeam(role)) throw new ApiFailure("Only its author or the team can delete it.", 403);
    unwrap(await db.from("masterclass_comments").delete().eq("id", comment.id));
    return { deleted: true };
  });
}
