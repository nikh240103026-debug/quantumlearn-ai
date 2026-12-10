import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, idField, readBody, unwrap, withAdmin } from "@/lib/api-route";
import { findLecture } from "@/lib/masterclass";
import { authors, COMMENT_COLUMNS, findComment, isMissingTable, type CommentRow } from "@/lib/masterclass-comments-server";

export const dynamic = "force-dynamic";

const LIMIT = 100;

// GET ?view=reported|doubts|recent: comments for the team to look at.
//   reported: reported or hidden, newest first
//   doubts:   doubts nobody has marked answered, oldest first
//   recent:   everything, newest first
export async function GET(request: Request) {
  return withAdmin("ADMIN_MASTERCLASS_COMMENTS", async ({ adminSupabase: db }) => {
    const view = new URL(request.url).searchParams.get("view") ?? "reported";
    let query = db.from("masterclass_comments").select(COMMENT_COLUMNS);

    if (view === "doubts") {
      query = query.eq("kind", "doubt").is("resolved_at", null).is("hidden_at", null).order("created_at", { ascending: true });
    } else if (view === "recent") {
      query = query.order("created_at", { ascending: false });
    } else {
      const { data, error } = await db.from("masterclass_comment_reports").select("comment_id").order("created_at", { ascending: false }).limit(500);
      if (error) {
        if (isMissingTable(error)) return { ready: false, comments: [] };
        throw error;
      }
      const hidden = unwrap(await db.from("masterclass_comments").select("id").not("hidden_at", "is", null).limit(LIMIT)) ?? [];
      const ids = [...new Set([...(data ?? []).map((row) => String(row.comment_id)), ...hidden.map((row) => String(row.id))])].slice(0, LIMIT);
      if (!ids.length) return { ready: true, comments: [] };
      query = query.in("id", ids).order("created_at", { ascending: false });
    }

    const { data, error } = await query.limit(LIMIT);
    if (error) {
      if (isMissingTable(error)) return { ready: false, comments: [] };
      throw error;
    }
    const rows = (data ?? []) as CommentRow[];
    const [names, reports] = await Promise.all([
      authors(db, rows.map((row) => row.user_id)),
      rows.length
        ? db.from("masterclass_comment_reports").select("comment_id").in("comment_id", rows.map((row) => row.id))
        : Promise.resolve({ data: [] as { comment_id: string }[] }),
    ]);
    const counts = new Map<string, number>();
    for (const report of reports.data ?? []) counts.set(String(report.comment_id), (counts.get(String(report.comment_id)) ?? 0) + 1);

    return {
      ready: true,
      comments: rows.map((row) => ({
        id: row.id,
        code: row.code,
        lecture: findLecture(row.code)?.lecture.title ?? row.code,
        t: row.t,
        kind: row.kind,
        reply: Boolean(row.parent_id),
        body: row.body,
        name: names.get(row.user_id)?.name ?? "Learner",
        team: names.get(row.user_id)?.team ?? false,
        resolved: Boolean(row.resolved_at),
        hidden: Boolean(row.hidden_at),
        reports: counts.get(row.id) ?? 0,
        createdAt: row.created_at,
      })),
    };
  });
}

// PATCH { id, hidden }: hide a comment from learners, or show it again.
export async function PATCH(request: Request) {
  return withAdmin("ADMIN_MASTERCLASS_COMMENTS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const comment = await findComment(db, idField(body.id));
    if (typeof body.hidden !== "boolean") throw new ApiFailure("Say whether to hide it.", 400);
    unwrap(await db.from("masterclass_comments").update({ hidden_at: body.hidden ? new Date().toISOString() : null }).eq("id", comment.id));
    // Showing it again clears its reports, so it isn't hidden again by old ones.
    if (!body.hidden) unwrap(await db.from("masterclass_comment_reports").delete().eq("comment_id", comment.id));
    await writeAdminAuditLog({
      supabase,
      action: body.hidden ? "masterclass.comment_hidden" : "masterclass.comment_shown",
      resourceType: "masterclass_comment",
      resourceId: comment.id,
      previousData: { body: comment.body, code: comment.code },
    });
    return { hidden: body.hidden };
  });
}

// DELETE { id }: remove a comment and its replies for good.
export async function DELETE(request: Request) {
  return withAdmin("ADMIN_MASTERCLASS_COMMENTS", async ({ adminSupabase: db, supabase }) => {
    const comment = await findComment(db, idField((await readBody(request)).id));
    unwrap(await db.from("masterclass_comments").delete().eq("id", comment.id));
    await writeAdminAuditLog({
      supabase,
      action: "masterclass.comment_deleted",
      resourceType: "masterclass_comment",
      resourceId: comment.id,
      previousData: { body: comment.body, code: comment.code, user_id: comment.user_id },
    });
  });
}
