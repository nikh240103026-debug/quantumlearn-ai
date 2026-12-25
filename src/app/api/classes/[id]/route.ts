import { createHash, randomUUID } from "node:crypto";

import { getAssessmentById } from "@/lib/assessment/assessmentService";
import { ApiFailure, dateField, idField, readBody, unwrap, withUser } from "@/lib/api-route";
import { completedKeys, getAssignments, getClass, getOwnClass } from "@/lib/classes";
import { readTask } from "@/lib/quantum/class-tasks";
import { isMissingColumnError } from "@/lib/supabase-errors";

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

// POST { kind: "lesson" | "assessment", refId, dueOn? } or { kind: "lab", link, dueOn? } adds an assignment.
export async function POST(request: Request, { params }: Context) {
  return withUser("CLASS", async (context) => {
    const { admin } = context;
    const group = await getOwnClass(context, idField((await params).id));
    const body = await readBody(request);
    let refId = typeof body.refId === "string" ? body.refId : "";

    let item: { id?: string; title: string; href: string; task?: string } | null = null;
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
    } else if (body.kind === "lab") {
      const { assignment, task } = labTask(body.link);
      const id = randomUUID();
      // The same task can't be added to a class twice.
      refId = createHash("sha256").update(task).digest("hex");
      item = { id, title: `Lab: ${assignment.title}`, href: `/lab-task/${id}`, task };
    }
    if (!item) throw new ApiFailure("Choose a lesson, an assessment or a lab task.", 400);

    const { error } = await admin.from("class_assignments").insert({
      class_id: group.id,
      kind: body.kind,
      ref_id: refId,
      due_on: dateField(body.dueOn),
      ...item,
    });
    if (error?.code === "23505") throw new ApiFailure("That is already assigned.", 409);
    // The lab-task migration hasn't been run.
    if (body.kind === "lab" && (isMissingColumnError(error) || error?.code === "23514")) {
      throw new ApiFailure("Lab tasks in classes aren't switched on yet. You can still share the link with your class.", 503);
    }
    if (error) throw error;
  });
}

function labTask(link: unknown) {
  try {
    return readTask(typeof link === "string" ? link : "");
  } catch (error) {
    throw new ApiFailure(error instanceof Error ? error.message : "That link couldn't be read.", 400);
  }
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
