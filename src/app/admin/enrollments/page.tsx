import Link from "next/link";
import { CheckCircle2, UserCheck, UserMinus, Users } from "lucide-react";

import { AdminPage, Badge, EmptyState, ErrorState, Section, StatCard, StatGrid } from "@/components/admin/AdminUI";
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

function percent(part: number, whole: number) {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

export default async function AdminEnrollmentsPage() {
  await requireAdmin();

  const { data, error } = await createSupabaseAdminClient().rpc("course_enrollment_stats");
  if (error) console.error("[ADMIN_ENROLLMENTS]", error);

  // Most-enrolled first; the RPC returns them in no useful order.
  const courses = ((data ?? []) as CourseStats[])
    .map((c) => ({ ...c, enrolled: Number(c.enrolled) || 0, completed: Number(c.completed) || 0, active: Number(c.active) || 0, inactive: Number(c.inactive) || 0 }))
    .sort((a, b) => b.enrolled - a.enrolled || Number(b.is_published) - Number(a.is_published) || a.title.localeCompare(b.title));

  const totals = courses.reduce(
    (sum, c) => ({ enrolled: sum.enrolled + c.enrolled, completed: sum.completed + c.completed, active: sum.active + c.active, inactive: sum.inactive + c.inactive }),
    { enrolled: 0, completed: 0, active: 0, inactive: 0 },
  );

  return (
    <AdminPage
      title="Enrollments"
      description="Who joined each course, who finished, and who stopped. Inactive means unfinished with no activity for 30 days."
    >
      {error ? (
        <ErrorState
          message={error.code === "PGRST202" ? "Enrollment isn't set up yet. Run the course_enrollments migration in Supabase." : "Unable to load enrollments. Refresh to try again."}
        />
      ) : courses.length === 0 ? (
        <EmptyState icon={<Users className="h-8 w-8" />} title="No courses yet" message="Enrollment numbers appear here once courses exist." />
      ) : (
        <>
          <StatGrid cols={4}>
            <StatCard label="Enrollments" value={totals.enrolled} icon={<Users className="h-4 w-4" />} tone="info" sub={`Across ${courses.length} ${courses.length === 1 ? "course" : "courses"}`} />
            <StatCard label="Completed" value={totals.completed} icon={<CheckCircle2 className="h-4 w-4" />} tone="success" sub={`${percent(totals.completed, totals.enrolled)}% of enrollments`} />
            <StatCard label="Active" value={totals.active} icon={<UserCheck className="h-4 w-4" />} tone="info" sub="Unfinished, active in 30 days" />
            <StatCard label="Inactive" value={totals.inactive} icon={<UserMinus className="h-4 w-4" />} tone="warning" sub="Unfinished, quiet for 30 days" />
          </StatGrid>

          <Section title="By course" padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="bg-white/[.025]">
                    {["Course", "Enrolled", "Active", "Inactive", "Completed", "Completion"].map((label, i) => (
                      <th key={label} scope="col" className={`px-5 py-3 text-[11px] font-semibold uppercase tracking-[.08em] text-white/40 ${i > 0 && i < 5 ? "text-right" : ""}`}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {courses.map((course, index) => {
                    const rate = percent(course.completed, course.enrolled);
                    return (
                      <tr key={course.course_id} className={index % 2 ? "bg-white/[.012]" : ""}>
                        <td className="max-w-[360px] px-5 py-3.5">
                          <Link href={`/admin/courses?edit=${course.course_id}`} className="block truncate text-sm font-medium text-white/85 hover:text-blue-200">
                            {course.title}
                          </Link>
                          {!course.is_published && <span className="mt-1 inline-block"><Badge>Draft</Badge></span>}
                        </td>
                        <td className="px-5 py-3.5 text-right text-sm tabular-nums text-white/80">{course.enrolled}</td>
                        <td className="px-5 py-3.5 text-right text-sm tabular-nums text-white/60">{course.active}</td>
                        <td className="px-5 py-3.5 text-right text-sm tabular-nums text-white/60">{course.inactive}</td>
                        <td className="px-5 py-3.5 text-right text-sm tabular-nums text-white/60">{course.completed}</td>
                        <td className="w-48 px-5 py-3.5">
                          {course.enrolled ? (
                            <div className="flex items-center gap-3">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.08]" aria-hidden>
                                <div className="h-full rounded-full bg-emerald-400/70" style={{ width: `${rate}%` }} />
                              </div>
                              <span className="w-10 text-right text-xs tabular-nums text-white/55">{rate}%</span>
                            </div>
                          ) : (
                            <span className="text-xs text-white/25">No learners yet</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </AdminPage>
  );
}
