import "server-only";

import { ApiFailure } from "@/lib/api-route";
import type { CommentKind, LectureComment } from "@/lib/masterclass-comments";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

type Db = ReturnType<typeof createSupabaseAdminClient>;

export type CommentRow = {
  id: string;
  code: string;
  user_id: string;
  parent_id: string | null;
  t: number | null;
  kind: CommentKind;
  body: string;
  resolved_at: string | null;
  hidden_at: string | null;
  created_at: string;
};

export const COMMENT_COLUMNS = "id, code, user_id, parent_id, t, kind, body, resolved_at, hidden_at, created_at";

/** Admins and tutors answer doubts and look after the comments. */
export const isTeam = (role: string | null | undefined) => role === "admin" || role === "tutor";

/** The comments tables are missing until migration 20261203000000 runs. */
export function isMissingTable(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === "PGRST205" || code === "42P01";
}

/** Names and team flags of the given people. */
export async function authors(db: Db, ids: string[]): Promise<Map<string, { name: string; team: boolean }>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const { data, error } = await db.from("profiles").select("id, full_name, username, role").in("id", unique);
  if (error) console.error("[MASTERCLASS_COMMENTS] names:", error);
  return new Map(
    (data ?? []).map((profile) => [
      String(profile.id),
      { name: String(profile.full_name || profile.username || "Learner").slice(0, 80), team: isTeam(profile.role) },
    ]),
  );
}

export function toComment(
  row: CommentRow,
  names: Map<string, { name: string; team: boolean }>,
  viewerId: string,
  reported: Set<string>,
): LectureComment {
  const author = names.get(row.user_id);
  return {
    id: row.id,
    parentId: row.parent_id,
    t: row.t,
    kind: row.kind,
    body: row.body,
    name: author?.name ?? "Learner",
    team: author?.team ?? false,
    mine: row.user_id === viewerId,
    resolved: Boolean(row.resolved_at),
    hidden: Boolean(row.hidden_at),
    reported: reported.has(row.id),
    createdAt: row.created_at,
  };
}

/** A comment by id, or a 404. */
export async function findComment(db: Db, id: string): Promise<CommentRow> {
  const { data, error } = await db.from("masterclass_comments").select(COMMENT_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    if (isMissingTable(error)) throw new ApiFailure("Comments aren't open yet.", 503);
    throw error;
  }
  if (!data) throw new ApiFailure("Comment not found.", 404);
  return data as CommentRow;
}
