import { ApiFailure, idField, limitRate, readBody, textField, withUser } from "@/lib/api-route";
import { COMMENT_MAX, COMMENT_RATE, type CommentKind } from "@/lib/masterclass-comments";
import {
  authors,
  COMMENT_COLUMNS,
  findComment,
  isMissingTable,
  isTeam,
  toComment,
  type CommentRow,
} from "@/lib/masterclass-comments-server";
import { lectureFrom } from "@/lib/masterclass-progress";
import { getVideo } from "@/lib/masterclass-server";
import { notify } from "@/lib/notifications/notify";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

const MAX_SHOWN = 500;

// GET: the lecture's comments and doubts. Hidden ones only for the team and
// their author. ready: false while the comments tables don't exist yet.
export async function GET(_request: Request, { params }: Context) {
  return withUser("MASTERCLASS_COMMENTS", async ({ user, role, admin: db }) => {
    const { lecture } = lectureFrom((await params).code);
    const team = isTeam(role);
    const { data, error } = await db
      .from("masterclass_comments")
      .select(COMMENT_COLUMNS)
      .eq("code", lecture.code)
      .order("created_at", { ascending: true })
      .limit(MAX_SHOWN);
    if (error) {
      if (isMissingTable(error)) return { ready: false, team, comments: [] };
      throw error;
    }

    const rows = ((data ?? []) as CommentRow[]).filter((row) => !row.hidden_at || team || row.user_id === user.id);
    const [names, reports] = await Promise.all([
      authors(db, rows.map((row) => row.user_id)),
      db.from("masterclass_comment_reports").select("comment_id").eq("user_id", user.id).limit(2000),
    ]);
    const reported = new Set((reports.data ?? []).map((report) => String(report.comment_id)));
    return { ready: true, team, comments: rows.map((row) => toComment(row, names, user.id, reported)) };
  }, { allowDuringMaintenance: true });
}

// POST { body, kind, t, parentId }: a comment or doubt at a moment of the
// video, or a reply to one.
export async function POST(request: Request, { params }: Context) {
  return withUser("MASTERCLASS_COMMENTS", async (context) => {
    const { user, admin: db } = context;
    const { lecture } = lectureFrom((await params).code);
    const input = await readBody(request);
    const body = textField(input.body, "Comment", COMMENT_MAX);

    const video = await getVideo(lecture.code);
    if (!video) throw new ApiFailure("This lecture has no video yet.", 404);

    let parent: CommentRow | null = null;
    let kind: CommentKind = input.kind === "doubt" ? "doubt" : "comment";
    let t: number | null = null;
    if (input.parentId !== undefined && input.parentId !== null) {
      parent = await findComment(db, idField(input.parentId));
      // One level of replies, on a comment people can see.
      if (parent.code !== lecture.code || parent.parent_id || parent.hidden_at) throw new ApiFailure("Comment not found.", 404);
      kind = "comment";
    } else if (input.t !== undefined && input.t !== null) {
      const seconds = Number(input.t);
      const end = video.durationSeconds ?? 86400;
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > end + 1) throw new ApiFailure("That time isn't in the video.", 400);
      t = Math.min(Math.floor(seconds), end);
    }

    await limitRate(context, "masterclass_comment", COMMENT_RATE, 3600);
    const { data, error } = await db
      .from("masterclass_comments")
      .insert({ code: lecture.code, user_id: user.id, parent_id: parent?.id ?? null, t, kind, body })
      .select(COMMENT_COLUMNS)
      .single();
    if (error) {
      if (isMissingTable(error)) throw new ApiFailure("Comments aren't open yet.", 503);
      throw error;
    }
    const row = data as CommentRow;

    if (parent && parent.user_id !== user.id) {
      const doubt = parent.kind === "doubt";
      await notify({
        userId: parent.user_id,
        type: "comment_reply",
        title: doubt ? `New answer to your doubt in ${lecture.code}` : `New reply in ${lecture.code}`,
        message: body.length > 140 ? `${body.slice(0, 139)}…` : body,
        href: `/masterclass/${lecture.code}#mc-comments`,
      });
    }

    const names = await authors(db, [user.id]);
    return { comment: toComment(row, names, user.id, new Set()) };
  });
}
