import { ApiFailure, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

type CourseStats = {
  course_id: string;
  title: string;
  is_published: boolean;
  enrolled: number;
  completed: number;
  active: number;
  inactive: number;
};

/*
 * GET /api/admin/enrollments
 * Per-course enrollment numbers (course_enrollment_stats RPC), most
 * enrolled first, plus totals. Same data as /admin/enrollments.
 * Inactive = unfinished with no activity for 30 days.
 */
export async function GET() {
  return withAdmin("ADMIN_ENROLLMENTS", async ({ adminSupabase }) => {
    const { data, error } = await adminSupabase.rpc("course_enrollment_stats");
    if (error) {
      if (error.code === "PGRST202") throw new ApiFailure("Enrollment isn't set up yet. Run the course_enrollments migration in Supabase.", 503);
      throw error;
    }
    const courses = ((data ?? []) as CourseStats[])
      .map((c) => ({ ...c, enrolled: Number(c.enrolled) || 0, completed: Number(c.completed) || 0, active: Number(c.active) || 0, inactive: Number(c.inactive) || 0 }))
      .sort((a, b) => b.enrolled - a.enrolled || Number(b.is_published) - Number(a.is_published) || a.title.localeCompare(b.title));
    const totals = courses.reduce(
      (sum, c) => ({ enrolled: sum.enrolled + c.enrolled, completed: sum.completed + c.completed, active: sum.active + c.active, inactive: sum.inactive + c.inactive }),
      { enrolled: 0, completed: 0, active: 0, inactive: 0 },
    );
    return { courses, totals };
  });
}
