import { AdminPage } from "@/components/admin/AdminUI";
import { requireAdmin } from "@/lib/admin";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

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

export default async function AdminEnrollmentsPage() {
  await requireAdmin();

  const { data, error } = await createSupabaseAdminClient().rpc("course_enrollment_stats");
  if (error) console.error("[ADMIN_ENROLLMENTS]", error);

  const courses = (data ?? []) as CourseStats[];

  return (
    <AdminPage
      title="Enrollments"
      description="Who joined, finished and stopped. Inactive means unfinished with no activity for 30 days."
    >
      {error ? (
        <p role="alert" className="rounded-xl bg-red-400/10 p-4 text-sm text-red-200">
          {error.code === "PGRST202"
            ? "Enrollment isn't set up yet. Run the course_enrollments migration in Supabase."
            : "Unable to load enrollments."}
        </p>
      ) : courses.length === 0 ? (
        <p className="rounded-xl bg-white/[.03] py-14 text-center text-sm text-white/45">No courses yet.</p>
      ) : (
        <ul className="space-y-4">
          {courses.map((course) => (
            <li key={course.course_id} className="rounded-xl bg-white/[.04] p-5">
              <h2 className="text-sm font-semibold text-white">
                {course.title}
                {!course.is_published && <span className="ml-2 font-normal text-white/40">Unpublished</span>}
              </h2>
              <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Enrolled", course.enrolled],
                  ["Completed", course.completed],
                  ["Active", course.active],
                  ["Inactive", course.inactive],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-white/45">{label}</dt>
                    <dd className="mt-1 text-2xl font-semibold text-white">{value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </AdminPage>
  );
}
