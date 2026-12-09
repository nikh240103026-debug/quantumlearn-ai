import { ApiFailure, idField, limitRate, readBody, requireTeacher, textField, unwrap, withUser } from "@/lib/api-route";
import { notify } from "@/lib/notifications/notify";
import { toSafeHttpUrl } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

const FIELDS = "id, course_id, title, url, description, status, feedback, submitted_at, reviewed_at";

// GET: my projects. GET ?review=1 (teachers): projects waiting for review.
export async function GET(request: Request) {
  return withUser("PROJECTS", async ({ admin, supabase, user, role }) => {
    const reviewing = new URL(request.url).searchParams.get("review") === "1";

    if (reviewing) {
      requireTeacher(role);
      const projects =
        unwrap(
          await admin
            .from("course_projects")
            .select(`${FIELDS}, user_id`)
            .eq("status", "submitted")
            .neq("user_id", user.id)
            .order("submitted_at")
            .limit(50),
        ) ?? [];
      const profiles = projects.length
        ? unwrap(await admin.from("profiles").select("id, full_name").in("id", projects.map((p) => p.user_id))) ?? []
        : [];
      const names = new Map(profiles.map((p) => [p.id, p.full_name]));
      return {
        projects: projects.map(({ user_id, ...project }) => ({ ...project, learner: names.get(user_id) || "Learner" })),
      };
    }

    const [courses, projects] = await Promise.all([
      supabase.from("courses").select("id, title").eq("is_published", true).order("created_at"),
      admin.from("course_projects").select(FIELDS).eq("user_id", user.id),
    ]);
    return {
      canReview: role === "tutor" || role === "admin",
      courses: unwrap(courses) ?? [],
      projects: unwrap(projects) ?? [],
    };
  }, { allowDuringMaintenance: true });
}

// POST { courseId, title, url, description }: submit or resubmit.
export async function POST(request: Request) {
  return withUser("PROJECTS", async (context) => {
    const { admin, supabase, user } = context;
    const body = await readBody(request);
    const courseId = idField(body.courseId);
    const title = textField(body.title, "Title", 160);
    const description = textField(body.description, "Description", 3000);
    const url = toSafeHttpUrl(textField(body.url, "Project link", 500));
    if (!url) throw new ApiFailure("The project link must start with http:// or https://.", 400);

    const course = unwrap(
      await supabase.from("courses").select("id").eq("id", courseId).eq("is_published", true).maybeSingle(),
    );
    if (!course) throw new ApiFailure("Course not found.", 404);

    await limitRate(context, "project_submit", 10, 86400);

    const existing = unwrap(
      await admin.from("course_projects").select("status").eq("user_id", user.id).eq("course_id", courseId).maybeSingle(),
    );
    if (existing?.status === "approved") throw new ApiFailure("This project is already approved.", 409);

    unwrap(
      await admin.from("course_projects").upsert(
        {
          user_id: user.id,
          course_id: courseId,
          title,
          url,
          description,
          status: "submitted",
          submitted_at: new Date().toISOString(),
        },
        { onConflict: "user_id,course_id" },
      ),
    );
  });
}

// PATCH { id, status: "approved" | "changes", feedback }: teacher review.
export async function PATCH(request: Request) {
  return withUser("PROJECTS", async ({ admin, user, role }) => {
    requireTeacher(role);
    const body = await readBody(request);
    if (body.status !== "approved" && body.status !== "changes") throw new ApiFailure("Choose a result.", 400);
    const feedback = textField(body.feedback, "Feedback", 3000);

    const project = unwrap(
      await admin
        .from("course_projects")
        .update({
          status: body.status,
          feedback,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", idField(body.id))
        .eq("status", "submitted")
        // Nobody reviews their own project.
        .neq("user_id", user.id)
        .select("user_id, title")
        .maybeSingle(),
    );
    if (!project) throw new ApiFailure("This project is no longer waiting for review.", 409);

    await notify({
      userId: project.user_id,
      type: "achievement",
      title: body.status === "approved" ? "Project approved" : "Project needs changes",
      message: `Your project "${project.title}" was reviewed.`,
      href: "/projects",
    });
  });
}
