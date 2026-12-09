import { getAssessmentById } from "@/lib/assessment/assessmentService";
import { ApiFailure, dateField, idField, readBody, unwrap, withUser } from "@/lib/api-route";
import { completedKeys, getAssignments, getClass, getOwnClass } from "@/lib/classes";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

// GET: the teacher's view, with each learner's progress.
export async function GET(_request: Request, { params }: Context) {
  return withUser("CLASS", async (context) => {
    const { admin } = context;
    const group = await getOwnClass(context, idField((await params).id));

    const members =
      unwrap(await admin.from("class_members").select("user_id").eq("class_id", group.id).order("joined_at").limit(500)) ??
      [];
    const ids = members.map((member) => member.user_id);
    const assignments = await getAssignments(context, [group.id]);

    const [profiles, done, lessons] = await Promise.all([
      ids.length
        ? admin.from("profiles").select("id, full_name, username").in("id", ids)
        : { data: [], error: null },
      completedKeys(context, ids, assignments),
      admin.from("lessons").select("id, title").eq("is_published", true).order("order_index"),
    ]);
    const names = new Map((unwrap(profiles) ?? []).map((p) => [p.id, p.full_name || p.username || "Learner"]));

    return {
      id: group.id,
      name: group.name,
      join_code: group.join_code,
      assignments: assignments.map(({ id, title, due_on }) => ({ id, title, due_on })),
      learners: ids.map((userId) => ({
        id: userId,
        name: names.get(userId) ?? "Learner",
        done: assignments.filter((a) => done.has(`${userId}:${a.kind}:${a.ref_id}`)).map((a) => a.id),
      })),
      lessons: unwrap(lessons) ?? [],
    };
  }, { allowDuringMaintenance: true });
}

// POST { kind: "lesson" | "assessment", refId, dueOn? } adds an assignment.
export async function POST(request: Request, { params }: Context) {
  return withUser("CLASS", async (context) => {
    const { admin } = context;
    const group = await getOwnClass(context, idField((await params).id));
    const body = await readBody(request);
    const refId = typeof body.refId === "string" ? body.refId : "";

    let item: { title: string; href: string } | null = null;
    if (body.kind === "lesson") {
      const lesson = unwrap(
        await admin
          .from("lessons")
          .select("title, slug")
          .eq("id", idField(refId))
          .eq("is_published", true)
          .maybeSingle(),
      );
      item = lesson && { title: lesson.title, href: `/learn/${lesson.slug}` };
    } else if (body.kind === "assessment") {
      const assessment = getAssessmentById(refId);
      item = assessment ? { title: assessment.title, href: `/practice/assessment/${assessment.id}` } : null;
    }
    if (!item) throw new ApiFailure("Choose a lesson or an assessment.", 400);

    const { error } = await admin.from("class_assignments").insert({
      class_id: group.id,
      kind: body.kind,
      ref_id: refId,
      due_on: dateField(body.dueOn),
      ...item,
    });
    if (error?.code === "23505") throw new ApiFailure("That is already assigned.", 409);
    if (error) throw error;
  });
}

// DELETE ?assignment=id | ?learner=id, otherwise delete (teacher) or leave (learner).
export async function DELETE(request: Request, { params }: Context) {
  return withUser("CLASS", async (context) => {
    const { admin, user } = context;
    const id = idField((await params).id);
    const query = new URL(request.url).searchParams;
    const assignment = query.get("assignment");
    const learner = query.get("learner");

    if (assignment || learner) {
      const group = await getOwnClass(context, id);
      unwrap(
        assignment
          ? await admin.from("class_assignments").delete().eq("class_id", group.id).eq("id", idField(assignment))
          : await admin.from("class_members").delete().eq("class_id", group.id).eq("user_id", idField(learner)),
      );
      return;
    }

    const group = await getClass(context, id);
    unwrap(
      group.owner_id === user.id
        ? await admin.from("classes").delete().eq("id", id)
        : await admin.from("class_members").delete().eq("class_id", id).eq("user_id", user.id),
    );
  });
}
