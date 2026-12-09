import { NextResponse, type NextRequest } from "next/server";

import { requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";
import { fetchAllPages } from "@/lib/supabase-batch";

export const dynamic = "force-dynamic";

/*
 * Admin courses API.
 *
 * Reads and writes use the service-role client after the admin check:
 * the admin's own session is subject to the paid-content RLS rules,
 * which hid lessons of paid courses and under-counted them.
 */

const COURSE_FIELDS = "id, title, slug, description, level, is_published, created_at, updated_at";
const LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SORTS = new Set(["created_at", "updated_at", "title"]);

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

function clientMeta(request: Request) {
  return {
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: request.headers.get("user-agent"),
  };
}

/** A search term that is safe inside a PostgREST or() filter. */
function searchPattern(raw: string | null): string {
  // Commas, brackets, quotes and dots end or break the filter; LIKE
  // wildcards would match too much. Each becomes "_" (any one character),
  // so "C++, (intro)" still finds the course instead of a 500.
  const text = (raw ?? "").trim().slice(0, 100).replace(/[%_,.()"'\\*:]/g, "_").replace(/\s+/g, " ");
  return text ? `%${text}%` : "";
}

function cleanTitle(value: unknown): string {
  const title = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!title) throw new ApiFailure("Enter a course title.", 400);
  if (title.length > 200) throw new ApiFailure("Course title can be up to 200 characters.", 400);
  return title;
}

function cleanSlug(value: unknown): string {
  const slug = typeof value === "string"
    ? value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    : "";
  if (!slug) throw new ApiFailure("Enter a slug: lowercase letters, numbers and dashes.", 400);
  if (slug.length > 120) throw new ApiFailure("Slug can be up to 120 characters.", 400);
  if (!SLUG_PATTERN.test(slug)) throw new ApiFailure("Slug can only use lowercase letters, numbers and dashes.", 400);
  return slug;
}

function cleanDescription(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new ApiFailure("Description must be text.", 400);
  const text = value.trim();
  if (text.length > 10000) throw new ApiFailure("Description can be up to 10,000 characters.", 400);
  return text || null;
}

/*
 * Live courses store "Beginner" / "Intermediate" / "Advanced", and the
 * course list shows the value as-is. The old form only knew lowercase
 * values and replaced anything else with "beginner", so saving an
 * Advanced course silently turned it into a beginner course.
 */
function cleanLevel(value: unknown): string {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  const match = LEVELS.find((level) => level.toLowerCase() === (text === "basic" ? "beginner" : text));
  if (!match) throw new ApiFailure("Pick a level: Beginner, Intermediate or Advanced.", 400);
  return match;
}

function cleanBoolean(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw new ApiFailure(`${name} must be true or false.`, 400);
  return value;
}

function courseId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value.trim())) throw new ApiFailure("Course not found.", 404);
  return value.trim();
}

async function slugTaken(db: Db, slug: string, exceptId?: string): Promise<boolean> {
  let query = db.from("courses").select("id").eq("slug", slug).limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).length > 0;
}

async function lessonCounts(db: Db, ids: string[]) {
  const counts = new Map<string, { total: number; published: number }>();
  if (!ids.length) return counts;
  const result = await fetchAllPages<{ course_id: string | null; is_published: boolean }>((from, to) =>
    db.from("lessons").select("course_id, is_published").in("course_id", ids).order("id").range(from, to),
  );
  if (result.error) throw result.error;
  for (const lesson of result.data) {
    if (!lesson.course_id) continue;
    const entry = counts.get(lesson.course_id) ?? { total: 0, published: 0 };
    entry.total += 1;
    if (lesson.is_published) entry.published += 1;
    counts.set(lesson.course_id, entry);
  }
  return counts;
}

/** Rows in `table` where `column` is one of `values`. A missing table counts as none. */
async function countRows(db: Db, table: string, column: string, values: string[]): Promise<number> {
  if (!values.length) return 0;
  let total = 0;
  for (let i = 0; i < values.length; i += 100) {
    const { count, error } = await db
      .from(table)
      .select("*", { count: "exact", head: true })
      .in(column, values.slice(i, i + 100));
    if (error) {
      if (error.code === "PGRST205" || error.code === "42P01") return 0;
      throw error;
    }
    total += count ?? 0;
  }
  return total;
}

export async function GET(request: NextRequest) {
  return withAdmin("ADMIN_COURSES_GET", async ({ adminSupabase: db }) => {
    const params = request.nextUrl.searchParams;

    // One course, for links like /admin/courses?edit=<id>.
    const oneId = params.get("id");
    if (oneId) {
      const id = courseId(oneId);
      const { data, error } = await db.from("courses").select(COURSE_FIELDS).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw new ApiFailure("Course not found. It may have been deleted.", 404);
      const counts = await lessonCounts(db, [id]);
      return {
        course: { ...data, lesson_count: counts.get(id)?.total ?? 0, published_lesson_count: counts.get(id)?.published ?? 0 },
      };
    }

    const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(params.get("pageSize")) || 20)));
    const pattern = searchPattern(params.get("search"));
    const published = params.get("published");
    const sort = SORTS.has(params.get("sort") ?? "") ? (params.get("sort") as string) : "created_at";
    const ascending = params.get("dir") === "asc";
    const searchFilter = pattern ? `title.ilike.${pattern},slug.ilike.${pattern}` : "";

    let query = db.from("courses").select(COURSE_FIELDS, { count: "exact" });
    if (searchFilter) query = query.or(searchFilter);
    if (published === "true" || published === "false") query = query.eq("is_published", published === "true");

    const from = (page - 1) * pageSize;
    const { data, error, count } = await query
      .order(sort, { ascending })
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;

    // Counts for the status tabs: same search, every status.
    const countFor = async (value: boolean) => {
      let q = db.from("courses").select("id", { count: "exact", head: true }).eq("is_published", value);
      if (searchFilter) q = q.or(searchFilter);
      const { count: n, error: e } = await q;
      if (e) throw e;
      return n ?? 0;
    };
    const [publishedCount, draftCount, lessons] = await Promise.all([
      countFor(true),
      countFor(false),
      lessonCounts(db, (data ?? []).map((c) => c.id)),
    ]);

    const total = count ?? 0;
    return {
      courses: (data ?? []).map((course) => ({
        ...course,
        lesson_count: lessons.get(course.id)?.total ?? 0,
        published_lesson_count: lessons.get(course.id)?.published ?? 0,
      })),
      counts: { all: publishedCount + draftCount, published: publishedCount, draft: draftCount },
      pagination: { page, pageSize, total, totalPages: total > 0 ? Math.ceil(total / pageSize) : 0 },
    };
  });
}

export async function POST(request: NextRequest) {
  return withAdmin("ADMIN_COURSES_POST", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const row = {
      title: cleanTitle(body.title),
      slug: cleanSlug(body.slug ?? body.title),
      description: cleanDescription(body.description),
      level: cleanLevel(body.level ?? "Beginner"),
      is_published: body.isPublished === undefined ? false : cleanBoolean(body.isPublished, "Published"),
    };

    if (await slugTaken(db, row.slug)) throw new ApiFailure("Another course already uses this slug.", 409);

    const { data, error } = await db.from("courses").insert(row).select(COURSE_FIELDS).single();
    if (error) {
      if (error.code === "23505") throw new ApiFailure("Another course already uses this slug.", 409);
      throw error;
    }

    await writeAdminAuditLog({
      supabase,
      action: "course.created",
      resourceType: "course",
      resourceId: data.id,
      newData: data,
      metadata: { adminUserId: admin.id },
      ...clientMeta(request),
    });

    return NextResponse.json({ course: { ...data, lesson_count: 0, published_lesson_count: 0 } }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withAdmin("ADMIN_COURSES_PATCH", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = courseId(body.id);

    const { data: previous, error: lookupError } = await db.from("courses").select(COURSE_FIELDS).eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!previous) throw new ApiFailure("Course not found. It may have been deleted.", 404);

    // Only fields the request sent change: a publish toggle must not
    // touch the title, description or level.
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = cleanTitle(body.title);
    if (body.slug !== undefined) updates.slug = cleanSlug(body.slug);
    if (body.description !== undefined) updates.description = cleanDescription(body.description);
    if (body.level !== undefined) updates.level = cleanLevel(body.level);
    if (body.isPublished !== undefined) updates.is_published = cleanBoolean(body.isPublished, "Published");
    if (!Object.keys(updates).length) throw new ApiFailure("Nothing to save.", 400);

    if (typeof updates.slug === "string" && updates.slug !== previous.slug && (await slugTaken(db, updates.slug, id))) {
      throw new ApiFailure("Another course already uses this slug.", 409);
    }

    updates.updated_at = new Date().toISOString();
    const { data, error } = await db.from("courses").update(updates).eq("id", id).select(COURSE_FIELDS).maybeSingle();
    if (error) {
      if (error.code === "23505") throw new ApiFailure("Another course already uses this slug.", 409);
      throw error;
    }
    if (!data) throw new ApiFailure("Course not found. It may have been deleted.", 404);

    await writeAdminAuditLog({
      supabase,
      action: updates.is_published !== undefined && Object.keys(updates).length === 2
        ? data.is_published ? "course.published" : "course.unpublished"
        : "course.updated",
      resourceType: "course",
      resourceId: id,
      previousData: previous,
      newData: data,
      metadata: { adminUserId: admin.id },
      ...clientMeta(request),
    });

    const counts = await lessonCounts(db, [id]);
    return {
      course: {
        ...data,
        lesson_count: counts.get(id)?.total ?? 0,
        published_lesson_count: counts.get(id)?.published ?? 0,
      },
    };
  });
}

/*
 * DELETE { id, deleteLessons? }
 *
 * Deleting a course cascades in the database to enrollments, reviews and
 * projects, and unlinks issued certificates. The old check only looked
 * at lessons, so an empty course with enrolled learners could be wiped
 * along with their enrollments and reviews. Anything a learner did with
 * the course now blocks the delete; unpublish instead.
 */
export async function DELETE(request: NextRequest) {
  return withAdmin("ADMIN_COURSES_DELETE", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = courseId(body.id);
    const deleteLessons = body.deleteLessons === true;

    const { data: course, error: lookupError } = await db.from("courses").select(COURSE_FIELDS).eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!course) throw new ApiFailure("Course not found. It may have been deleted.", 404);

    const { data: lessons, error: lessonError } = await db.from("lessons").select("id, slug").eq("course_id", id);
    if (lessonError) throw lessonError;
    const lessonIds = (lessons ?? []).map((l) => l.id);
    const lessonSlugs = (lessons ?? []).map((l) => l.slug).filter(Boolean);

    if (lessonIds.length && !deleteLessons) {
      return NextResponse.json(
        {
          error: `This course has ${lessonIds.length} ${lessonIds.length === 1 ? "lesson" : "lessons"}. Confirm to delete them too.`,
          lessonCount: lessonIds.length,
        },
        { status: 409 },
      );
    }

    const checks: [string, number][] = [
      ["enrollments", await countRows(db, "course_enrollments", "course_id", [id])],
      ["lesson progress records", await countRows(db, "user_progress", "course_id", [id])],
      ["reviews", await countRows(db, "course_reviews", "course_id", [id])],
      ["project submissions", await countRows(db, "course_projects", "course_id", [id])],
      ["certificates", await countRows(db, "certificates", "course_id", [id])],
      ["products or orders", (await countRows(db, "products", "course_id", [id])) + (await countRows(db, "orders", "course_id", [id]))],
      ["quiz results", await countRows(db, "lesson_quiz_results", "lesson_id", lessonIds)],
      ["learner notes", await countRows(db, "lesson_notes", "lesson_id", lessonIds)],
      ["practice results", await countRows(db, "practice_results", "lesson_slug", lessonSlugs)],
    ];
    const used = checks.filter(([, n]) => n > 0);
    if (used.length) {
      return NextResponse.json(
        {
          error: `Learners have used this course (${used.map(([label, n]) => `${n} ${label}`).join(", ")}). Unpublish it instead of deleting it.`,
          dependencyCount: used.reduce((sum, [, n]) => sum + n, 0),
        },
        { status: 409 },
      );
    }

    if (lessonIds.length) {
      // Chapters hang off lessons; remove them first so no rows are left pointing at nothing.
      for (let i = 0; i < lessonIds.length; i += 100) {
        const { error } = await db.from("chapters").delete().in("lesson_id", lessonIds.slice(i, i + 100));
        if (error && error.code !== "PGRST205" && error.code !== "42P01") throw error;
      }
      const { error } = await db.from("lessons").delete().eq("course_id", id);
      if (error) throw error;
    }

    const { error } = await db.from("courses").delete().eq("id", id);
    if (error) throw error;

    await writeAdminAuditLog({
      supabase,
      action: "course.deleted",
      resourceType: "course",
      resourceId: id,
      previousData: course,
      metadata: { adminUserId: admin.id, deletedLessons: lessonIds.length },
      ...clientMeta(request),
    });

    return { success: true, deletedLessons: lessonIds.length };
  });
}
