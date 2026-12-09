import { displayName } from "@/components/admin/users/types";
import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, textField, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/*
 * Internal notes admins keep about an account (never shown to the user).
 *   GET    /api/admin/users/[id]/notes
 *   POST   { body, pinned? }       add a note
 *   PATCH  { noteId, pinned }      pin / unpin
 *   DELETE ?noteId=                remove (your own notes only)
 */

type Ctx = { params: Promise<{ id: string }> };
type NoteRow = { id: string; user_id: string; author_id: string | null; body: string; pinned: boolean; created_at: string };

const MISSING = "Notes aren't set up yet. Run the admin app migration (20261210000000) in Supabase.";

function missingTable(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  return code === "42P01" || code === "PGRST205";
}

async function userId(params: Ctx["params"]) {
  const { id } = await params;
  if (!UUID.test(id)) throw new ApiFailure("Pick a valid user.", 400);
  return id;
}

export async function GET(_request: Request, { params }: Ctx) {
  return withAdmin("ADMIN_USER_NOTES", async ({ adminSupabase, admin }) => {
    const id = await userId(params);
    const { data, error } = await adminSupabase
      .from("admin_user_notes")
      .select("id, user_id, author_id, body, pinned, created_at")
      .eq("user_id", id)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      if (missingTable(error)) throw new ApiFailure(MISSING, 503);
      throw error;
    }
    const notes = (data ?? []) as NoteRow[];
    const authorIds = [...new Set(notes.map((n) => n.author_id).filter((x): x is string => !!x))];
    const { data: authors } = authorIds.length
      ? await adminSupabase.from("profiles").select("id, full_name, username").in("id", authorIds)
      : { data: [] };
    const names = new Map((authors ?? []).map((a) => [a.id, displayName(a)]));
    return {
      notes: notes.map((n) => ({
        ...n,
        author_name: n.author_id ? (n.author_id === admin.id ? "You" : names.get(n.author_id) ?? "Former admin") : "Former admin",
        mine: n.author_id === admin.id,
      })),
    };
  });
}

export async function POST(request: Request, { params }: Ctx) {
  return withAdmin("ADMIN_USER_NOTES", async ({ supabase, adminSupabase, admin }) => {
    const id = await userId(params);
    const body = await readBody(request);
    const text = textField(body.body, "Note", 4000);
    const { data: profile } = await adminSupabase.from("profiles").select("id").eq("id", id).maybeSingle();
    if (!profile) throw new ApiFailure("User not found.", 404);
    const { data, error } = await adminSupabase
      .from("admin_user_notes")
      .insert({ user_id: id, author_id: admin.id, body: text, pinned: body.pinned === true })
      .select("id, user_id, author_id, body, pinned, created_at")
      .single();
    if (error) {
      if (missingTable(error)) throw new ApiFailure(MISSING, 503);
      throw error;
    }
    await writeAdminAuditLog({ supabase, action: "user.note_added", resourceType: "user", resourceId: id, newData: { noteId: data.id } });
    return { note: { ...data, author_name: "You", mine: true } };
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return withAdmin("ADMIN_USER_NOTES", async ({ adminSupabase }) => {
    const id = await userId(params);
    const body = await readBody(request);
    if (typeof body.noteId !== "string" || !UUID.test(body.noteId) || typeof body.pinned !== "boolean") {
      throw new ApiFailure("Invalid request.", 400);
    }
    const { data, error } = await adminSupabase
      .from("admin_user_notes")
      .update({ pinned: body.pinned })
      .eq("id", body.noteId)
      .eq("user_id", id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiFailure("Note not found.", 404);
    return { ok: true };
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return withAdmin("ADMIN_USER_NOTES", async ({ supabase, adminSupabase, admin }) => {
    const id = await userId(params);
    const noteId = new URL(request.url).searchParams.get("noteId") ?? "";
    if (!UUID.test(noteId)) throw new ApiFailure("Invalid request.", 400);
    const { data, error } = await adminSupabase
      .from("admin_user_notes")
      .delete()
      .eq("id", noteId)
      .eq("user_id", id)
      .eq("author_id", admin.id)
      .select("id, body")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiFailure("You can only remove your own notes.", 404);
    await writeAdminAuditLog({ supabase, action: "user.note_removed", resourceType: "user", resourceId: id, previousData: data });
    return { ok: true };
  });
}
