import { ApiFailure, limitRate, readBody, requireTeacher, textField, unwrap, withUser } from "@/lib/api-route";
import { completedKeys, getAssignments, newJoinCode } from "@/lib/classes";

export const dynamic = "force-dynamic";

const MAX_CLASSES = 50;

// GET: classes I teach and classes I've joined (with my assignments).
export async function GET() {
  return withUser("CLASSES", async (context) => {
    const { admin, user, role } = context;

    const [teaching, memberships] = await Promise.all([
      admin.from("classes").select("id, name, join_code").eq("owner_id", user.id).order("created_at"),
      admin.from("class_members").select("class_id").eq("user_id", user.id),
    ]);

    const ids = (unwrap(memberships) ?? []).map((row) => row.class_id);
    const joined = ids.length
      ? unwrap(await admin.from("classes").select("id, name, owner_id").in("id", ids).order("created_at")) ?? []
      : [];
    const owners = joined.length
      ? unwrap(await admin.from("profiles").select("id, full_name").in("id", joined.map((c) => c.owner_id))) ?? []
      : [];
    const assignments = await getAssignments(context, ids);
    const sessions = ids.length
      ? await admin
          .from("class_sessions")
          .select("id, class_id, title, starts_at, minutes, recording_url")
          .in("class_id", ids)
          .gt("starts_at", new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString())
          .order("starts_at")
          .limit(200)
      : { data: [], error: null };
    // Classes still work if this migration hasn't been run.
    if (sessions.error) console.error("[CLASSES] sessions:", sessions.error);
    const done = await completedKeys(context, [user.id], assignments);
    const ownerName = new Map(owners.map((owner) => [owner.id, owner.full_name]));

    return {
      canTeach: role === "tutor" || role === "admin",
      teaching: unwrap(teaching) ?? [],
      joined: joined.map((group) => ({
        id: group.id,
        name: group.name,
        teacher: ownerName.get(group.owner_id) || "Teacher",
        sessions: (sessions.data ?? [])
          .filter((s) => s.class_id === group.id)
          // Never the meeting link: /api/sessions/[id] gives it on time.
          .map(({ id, title, starts_at, minutes, recording_url }) => ({ id, title, starts_at, minutes, recording_url })),
        assignments: assignments
          .filter((a) => a.class_id === group.id)
          .map((a) => ({
            id: a.id,
            title: a.title,
            href: a.href,
            due_on: a.due_on,
            done: done.has(`${user.id}:${a.kind}:${a.ref_id}`),
          })),
      })),
    };
  }, { allowDuringMaintenance: true });
}

// POST { name } creates a class, POST { code } joins one.
export async function POST(request: Request) {
  return withUser("CLASSES", async (context) => {
    const { admin, user, role } = context;
    const body = await readBody(request);

    if ("code" in body) {
      await limitRate(context, "class_join", 10, 600);
      const code = textField(body.code, "Class code", 20).toUpperCase().replace(/[^A-Z0-9]/g, "");
      const group = unwrap(
        await admin.from("classes").select("id, owner_id").eq("join_code", code).maybeSingle(),
      );
      if (!group) throw new ApiFailure("No class has that code.", 404);
      if (group.owner_id === user.id) throw new ApiFailure("You teach this class.", 400);

      unwrap(
        await admin
          .from("class_members")
          .upsert({ class_id: group.id, user_id: user.id }, { onConflict: "class_id,user_id", ignoreDuplicates: true }),
      );
      return { id: group.id };
    }

    requireTeacher(role);
    const name = textField(body.name, "Class name", 100);
    const { count, error: countError } = await admin
      .from("classes")
      .select("id", { count: "exact" })
      .eq("owner_id", user.id)
      .limit(1);
    if (countError) throw countError;
    if ((count ?? 0) >= MAX_CLASSES) throw new ApiFailure(`You can have up to ${MAX_CLASSES} classes.`, 400);

    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, error } = await admin
        .from("classes")
        .insert({ owner_id: user.id, name, join_code: newJoinCode() })
        .select("id")
        .single();
      if (!error) return data;
      if (error.code !== "23505") throw error;
    }
    throw new Error("No free join code");
  });
}
