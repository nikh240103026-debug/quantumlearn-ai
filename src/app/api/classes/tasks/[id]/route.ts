import { ApiFailure, idField, limitRate, readBody, unwrap, withUser, type ApiContext } from "@/lib/api-route";
import { getClass } from "@/lib/classes";
import { decodeAssignment } from "@/lib/quantum/assignments";
import { checkTask, learnerTask } from "@/lib/quantum/class-tasks";
import { readCircuitDocument } from "@/lib/quantum/lab-storage";
import { isMissingColumnError } from "@/lib/supabase-errors";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** The task, for the class's teacher and its learners only. */
async function openTask(context: ApiContext, id: string) {
  const { admin, user } = context;
  const missing = () => new ApiFailure("This task isn't in any of your classes. Join the class first, then open it from Classes.", 404);

  const { data: row, error } = await admin
    .from("class_assignments")
    .select("id, class_id, task")
    .eq("id", id)
    .eq("kind", "lab")
    .maybeSingle();
  if (error && !isMissingColumnError(error)) throw error;
  if (!row?.task) throw missing();

  const group = await getClass(context, row.class_id);
  const teaches = group.owner_id === user.id;
  if (!teaches) {
    const member = unwrap(
      await admin.from("class_members").select("user_id").eq("class_id", group.id).eq("user_id", user.id).maybeSingle(),
    );
    if (!member) throw missing();
  }
  return { assignment: decodeAssignment(row.task), className: group.name as string, teaches };
}

export async function GET(_request: Request, { params }: Context) {
  return withUser("CLASS_TASK", async (context) => {
    const id = idField((await params).id);
    const { assignment, className } = await openTask(context, id);
    return { className, task: learnerTask(assignment, `class-${id}`) };
  }, { allowDuringMaintenance: true });
}

// POST { document } checks a circuit and records it. A teacher trying their own task isn't recorded.
export async function POST(request: Request, { params }: Context) {
  return withUser("CLASS_TASK", async (context) => {
    const { admin, user } = context;
    const id = idField((await params).id);
    const { assignment, teaches } = await openTask(context, id);
    const document = readCircuitDocument((await readBody(request)).document);
    await limitRate(context, "class_task_check", 60, 600);

    const result = checkTask(assignment, document);

    if (!teaches) {
      const before = unwrap(
        await admin.from("class_lab_results").select("attempts, solved_at").eq("assignment_id", id).eq("user_id", user.id).maybeSingle(),
      );
      const now = new Date().toISOString();
      unwrap(
        await admin.from("class_lab_results").upsert(
          {
            assignment_id: id,
            user_id: user.id,
            attempts: (before?.attempts ?? 0) + 1,
            solved_at: before?.solved_at ?? (result.passed ? now : null),
            updated_at: now,
          },
          { onConflict: "assignment_id,user_id" },
        ),
      );
    }

    return { result, ...(result.passed && { explanation: assignment.explanation || "Well done." }) };
  });
}
