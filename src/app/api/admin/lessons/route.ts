import { NextResponse, type NextRequest } from "next/server";

import { requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/*
 * Admin lessons API.
 *
 * Reads and writes use the service-role client after the admin check:
 * the admin's own session is subject to the paid-content RLS rules.
 *
 * The list leaves out `content` (it can be hundreds of KB per lesson);
 * the editor loads one lesson with `?id=`.
 */

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

const LIST_FIELDS =
  "id, course_id, title, slug, description, order_index, duration_minutes, is_published, created_at, updated_at, courses ( id, title, slug )";
const FULL_FIELDS =
  "id, course_id, title, slug, description, content, order_index, duration_minutes, is_published, created_at, updated_at";
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_CONTENT = 500_000;
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

function clientMeta(request: Request) {
  return {
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: request.headers.get("user-agent"),
  };
}

/** A search term that is safe inside a PostgREST or() filter. */
function searchPattern(raw: string | null): string {
  const text = (raw ?? "").trim().slice(0, 100).replace(/[%_,.()"'\\*:]/g, "_").replace(/\s+/g, " ");
  return text ? `%${text}%` : "";
}

function uuid(value: unknown, message: string): string {
  if (typeof value !== "string" || !UUID.test(value.trim())) throw new ApiFailure(message, 404);
  return value.trim();
}

function cleanTitle(value: unknown): string {
  const title = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!title) throw new ApiFailure("Enter a lesson title.", 400);
  if (title.length > 160) throw new ApiFailure("Lesson title can be up to 160 characters.", 400);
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

// Long text used to be cut off silently at the limit; say so instead.
function cleanText(value: unknown, name: string, max: number, trim = true): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new ApiFailure(`${name} must be text.`, 400);
  if (value.length > max) throw new ApiFailure(`${name} can be up to ${max.toLocaleString("en-IN")} characters.`, 400);
  const text = trim ? value.trim() : value.replace(/\s+$/, "");
  return text.trim() ? text : null;
}

function cleanOrder(value: unknown): number {
  const number = Number(value);
  if (value === "" || value === null || typeof value === "boolean" || !Number.isInteger(number) || number < 1 || number > 100000) {
    throw new ApiFailure("Order must be a whole number from 1 to 100,000.", 400);
  }
  return number;
}

function cleanDuration(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (typeof value === "boolean" || !Number.isInteger(number) || number < 1 || number > 1440) {
    throw new ApiFailure("Duration must be a whole number of minutes from 1 to 1440.", 400);
  }
  return number;
}

function cleanBoolean(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw new ApiFailure(`${name} must be true or false.`, 400);
  return value;
}

async function count(db: Db, table: string, column: string, value: string): Promise<number> {
  const { count: n, error } = await db.from(table).select("*", { count: "exact", head: true }).eq(column, value);
  if (error) {
    if (MISSING_TABLE.has(error.code)) return 0;
    throw error;
  }
  return n ?? 0;
}

/*
 * Lesson pages are found by slug alone (/learn/<slug>), so a slug must be
 * unique across all courses. The old check was per course: two courses
 * with the same lesson slug broke both lesson pages.
 */
async function assertSlugFree(db: Db, slug: string, exceptId?: string) {
  let query = db.from("lessons").select("id, courses ( title )").eq("slug", slug).limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data, error } = await query;
  if (error) throw error;
  if (data?.length) {
    const owner = data[0].courses as { title?: string } | { title?: string }[] | null;
    const title = Array.isArray(owner) ? owner[0]?.title : owner?.title;
    throw new ApiFailure(`Another lesson${title ? ` in "${title}"` : ""} already uses this slug. Slugs must be unique across all courses.`, 409);
  }
}

async function assertOrderFree(db: Db, courseId: string, order: number, exceptId?: string) {
  let query = db.from("lessons").select("id, title").eq("course_id", courseId).eq("order_index", order).limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data, error } = await query;
  if (error) throw error;
  if (data?.length) throw new ApiFailure(`Order ${order} is already used by "${data[0].title}" in this course.`, 409);
}

async function nextOrder(db: Db, courseId: string): Promise<number> {
  const { data, error } = await db
    .from("lessons")
    .select("order_index")
    .eq("course_id", courseId)
    .order("order_index", { ascending: false })
    .limit(1);
  if (error) throw error;
  return (data?.[0]?.order_index ?? 0) + 1;
}

async function assertCourse(db: Db, courseId: string) {
  const { data, error } = await db.from("courses").select("id").eq("id", courseId).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiFailure("The selected course no longer exists.", 404);
}

/*
 * Curriculum topics a lesson counts towards on the roadmap (lesson_topics).
 * Optional on POST and PATCH: leaving `topicIds` out keeps the links as
 * they are, so older clients (the admin phone app) are unaffected.
 */
const MAX_LESSON_TOPICS = 3;

function cleanTopicIds(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((id) => typeof id !== "string" || !id.trim() || id.length > 100)) {
    throw new ApiFailure("Topics must be a list of topic ids.", 400);
  }
  const ids = [...new Set(value.map((id: string) => id.trim()))].sort();
  if (ids.length > MAX_LESSON_TOPICS) throw new ApiFailure(`Pick up to ${MAX_LESSON_TOPICS} topics.`, 400);
  return ids;
}

/** The lesson's topic ids, sorted; [] while lesson_topics doesn't exist yet. */
async function lessonTopicIds(db: Db, lessonId: string): Promise<string[]> {
  const { data, error } = await db.from("lesson_topics").select("topic_id").eq("lesson_id", lessonId);
  if (error) {
    if (MISSING_TABLE.has(error.code)) return [];
    throw error;
  }
  return (data ?? []).map((row) => String(row.topic_id)).sort();
}

/** Replaces the lesson's topic links. Returns the old ids when anything changed, else null. */
async function syncLessonTopics(db: Db, lessonId: string, topicIds: string[]): Promise<string[] | null> {
  const previous = await lessonTopicIds(db, lessonId);
  if (previous.join("|") === topicIds.join("|")) return null;

  if (topicIds.length) {
    const { data, error } = await db.from("curriculum_topics").select("id").in("id", topicIds);
    if (error) throw error;
    const known = new Set((data ?? []).map((row) => String(row.id)));
    const unknown = topicIds.filter((id) => !known.has(id));
    if (unknown.length) throw new ApiFailure(`Unknown topic: ${unknown[0]}.`, 400);
  }

  const removed = previous.filter((id) => !topicIds.includes(id));
  const added = topicIds.filter((id) => !previous.includes(id));

  if (removed.length) {
    const { error } = await db.from("lesson_topics").delete().eq("lesson_id", lessonId).in("topic_id", removed);
    if (error) {
      if (MISSING_TABLE.has(error.code)) throw new ApiFailure("Topic links need the lesson_topics migration. Run it first.", 503);
      throw error;
    }
  }
  if (added.length) {
    const { error } = await db.from("lesson_topics").insert(added.map((topicId) => ({ lesson_id: lessonId, topic_id: topicId })));
    if (error) {
      if (MISSING_TABLE.has(error.code)) throw new ApiFailure("Topic links need the lesson_topics migration. Run it first.", 503);
      throw error;
    }
  }
  return previous;
}

function conflict(error: { code?: string }): never {
  if (error.code === "23505") throw new ApiFailure("Another lesson already uses this slug or order.", 409);
  throw error;
}

export async function GET(request: NextRequest) {
  return withAdmin("ADMIN_LESSONS_GET", async ({ adminSupabase: db }) => {
    const params = request.nextUrl.searchParams;

    // One lesson with its content, for the editor.
    const oneId = params.get("id");
    if (oneId) {
      const id = uuid(oneId, "Lesson not found.");
      const { data, error } = await db.from("lessons").select(FULL_FIELDS).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw new ApiFailure("Lesson not found. It may have been deleted.", 404);
      const [progressCount, chapterCount, topicIds] = await Promise.all([
        count(db, "user_progress", "lesson_id", id),
        count(db, "chapters", "lesson_id", id),
        lessonTopicIds(db, id),
      ]);
      return { lesson: data, progressCount, chapterCount, topicIds };
    }

    const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(params.get("pageSize")) || 25)));
    const pattern = searchPattern(params.get("search"));
    const courseId = params.get("courseId")?.trim() ?? "";
    const published = params.get("published");
    const searchFilter = pattern ? `title.ilike.${pattern},slug.ilike.${pattern},description.ilike.${pattern}` : "";
    if (courseId && !UUID.test(courseId)) throw new ApiFailure("Course not found.", 404);

    let query = db.from("lessons").select(LIST_FIELDS, { count: "exact" });
    if (courseId) query = query.eq("course_id", courseId);
    if (published === "true" || published === "false") query = query.eq("is_published", published === "true");
    if (searchFilter) query = query.or(searchFilter);

    const from = (page - 1) * pageSize;
    const { data, error, count: total } = await query
      .order("course_id", { ascending: true })
      .order("order_index", { ascending: true })
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;

    const countFor = async (value: boolean) => {
      let q = db.from("lessons").select("id", { count: "exact", head: true }).eq("is_published", value);
      if (courseId) q = q.eq("course_id", courseId);
      if (searchFilter) q = q.or(searchFilter);
      const { count: n, error: e } = await q;
      if (e) throw e;
      return n ?? 0;
    };
    const [publishedCount, draftCount] = await Promise.all([countFor(true), countFor(false)]);

    return {
      lessons: data ?? [],
      counts: { all: publishedCount + draftCount, published: publishedCount, draft: draftCount },
      nextOrder: courseId ? await nextOrder(db, courseId) : null,
      pagination: { page, pageSize, total: total ?? 0, totalPages: Math.ceil((total ?? 0) / pageSize) },
    };
  });
}

export async function POST(request: NextRequest) {
  return withAdmin("ADMIN_LESSONS_POST", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const courseId = uuid(body.courseId, "Pick a course for this lesson.");
    const title = cleanTitle(body.title);
    const slug = cleanSlug(body.slug || title);
    const topicIds = cleanTopicIds(body.topicIds);

    await assertCourse(db, courseId);
    await assertSlugFree(db, slug);

    // Blank order puts the lesson at the end of the course.
    const orderIndex = body.orderIndex === undefined || body.orderIndex === null || body.orderIndex === ""
      ? await nextOrder(db, courseId)
      : cleanOrder(body.orderIndex);
    await assertOrderFree(db, courseId, orderIndex);

    const row = {
      course_id: courseId,
      title,
      slug,
      description: cleanText(body.description, "Description", 5000),
      content: cleanText(body.content, "Lesson content", MAX_CONTENT, false),
      order_index: orderIndex,
      duration_minutes: cleanDuration(body.durationMinutes),
      is_published: body.isPublished === undefined ? false : cleanBoolean(body.isPublished, "Published"),
    };

    const { data: lesson, error } = await db.from("lessons").insert(row).select(FULL_FIELDS).single();
    if (error) conflict(error);

    if (topicIds?.length) await syncLessonTopics(db, lesson!.id, topicIds);

    await writeAdminAuditLog({
      supabase,
      action: "lesson.created",
      resourceType: "lesson",
      resourceId: lesson!.id,
      newData: { ...lesson!, content: undefined, content_length: lesson!.content?.length ?? 0 },
      metadata: { adminUserId: admin.id, courseId, ...(topicIds?.length ? { topicIds } : {}) },
      ...clientMeta(request),
    });

    return NextResponse.json({ lesson, topicIds: topicIds ?? [] }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withAdmin("ADMIN_LESSONS_PATCH", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = uuid(body.id, "Lesson not found.");

    const { data: previous, error: lookupError } = await db.from("lessons").select(FULL_FIELDS).eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!previous) throw new ApiFailure("Lesson not found. It may have been deleted.", 404);

    const updates: Record<string, unknown> = {};
    if (body.courseId !== undefined) updates.course_id = uuid(body.courseId, "Pick a course for this lesson.");
    if (body.title !== undefined) updates.title = cleanTitle(body.title);
    if (body.slug !== undefined) updates.slug = cleanSlug(body.slug);
    if (body.description !== undefined) updates.description = cleanText(body.description, "Description", 5000);
    if (body.content !== undefined) updates.content = cleanText(body.content, "Lesson content", MAX_CONTENT, false);
    if (body.orderIndex !== undefined) updates.order_index = cleanOrder(body.orderIndex);
    if (body.durationMinutes !== undefined) updates.duration_minutes = cleanDuration(body.durationMinutes);
    if (body.isPublished !== undefined) updates.is_published = cleanBoolean(body.isPublished, "Published");

    // Drop fields that didn't change, so the checks below only run when needed.
    for (const key of Object.keys(updates)) {
      if (updates[key] === (previous as Record<string, unknown>)[key]) delete updates[key];
    }

    // Topic links are their own table. They are saved after the lesson
    // itself, so a refused lesson change leaves them as they were.
    const topicIds = cleanTopicIds(body.topicIds);
    const saveTopics = async () => {
      const previousTopicIds = topicIds ? await syncLessonTopics(db, id, topicIds) : null;
      if (previousTopicIds) {
        await writeAdminAuditLog({
          supabase,
          action: "lesson.topics_updated",
          resourceType: "lesson",
          resourceId: id,
          previousData: { topicIds: previousTopicIds },
          newData: { topicIds },
          metadata: { adminUserId: admin.id },
          ...clientMeta(request),
        });
      }
      return { topicIds: topicIds ?? (await lessonTopicIds(db, id)), changed: Boolean(previousTopicIds) };
    };

    if (!Object.keys(updates).length) {
      const topics = await saveTopics();
      return { lesson: previous, topicIds: topics.topicIds, unchanged: !topics.changed };
    }

    const nextCourse = (updates.course_id as string | undefined) ?? previous.course_id;
    if (updates.course_id !== undefined) {
      await assertCourse(db, nextCourse);
      // Progress rows carry the course id; moving the lesson would
      // leave them counted against the old course.
      const progress = await count(db, "user_progress", "lesson_id", id);
      if (progress > 0) {
        throw new ApiFailure(
          `${progress} ${progress === 1 ? "learner has" : "learners have"} progress in this lesson, so it can't move to another course. Copy it instead.`,
          409,
        );
      }
    }
    if (updates.slug !== undefined) await assertSlugFree(db, updates.slug as string, id);
    if (updates.order_index !== undefined || updates.course_id !== undefined) {
      await assertOrderFree(db, nextCourse, (updates.order_index as number | undefined) ?? previous.order_index, id);
    }

    updates.updated_at = new Date().toISOString();
    const { data: lesson, error } = await db.from("lessons").update(updates).eq("id", id).select(FULL_FIELDS).maybeSingle();
    if (error) conflict(error);
    if (!lesson) throw new ApiFailure("Lesson not found. It may have been deleted.", 404);

    const keys = Object.keys(updates).filter((k) => k !== "updated_at");
    const strip = (row: typeof previous) => ({ ...row, content: undefined, content_length: row.content?.length ?? 0 });
    await writeAdminAuditLog({
      supabase,
      action: keys.length === 1 && keys[0] === "is_published"
        ? lesson.is_published ? "lesson.published" : "lesson.unpublished"
        : "lesson.updated",
      resourceType: "lesson",
      resourceId: id,
      previousData: strip(previous),
      newData: strip(lesson),
      metadata: { adminUserId: admin.id, changed: keys },
      ...clientMeta(request),
    });

    return { lesson, topicIds: (await saveTopics()).topicIds };
  });
}

/*
 * DELETE { id }
 *
 * Notes, quiz results, translations and sources cascade away with the
 * lesson in the database, so anything a learner did with it blocks the
 * delete. Unpublish instead.
 */
export async function DELETE(request: NextRequest) {
  return withAdmin("ADMIN_LESSONS_DELETE", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = uuid(body.id, "Lesson not found.");

    const { data: lesson, error: lookupError } = await db
      .from("lessons")
      .select("id, course_id, title, slug, description, order_index, is_published")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!lesson) throw new ApiFailure("Lesson not found. It may have been deleted.", 404);

    const checks: [string, number][] = [
      ["progress records", await count(db, "user_progress", "lesson_id", id)],
      ["quiz results", await count(db, "lesson_quiz_results", "lesson_id", id)],
      ["notes", await count(db, "lesson_notes", "lesson_id", id)],
      ["practice results", lesson.slug ? await count(db, "practice_results", "lesson_slug", lesson.slug) : 0],
    ];
    const used = checks.filter(([, n]) => n > 0);
    if (used.length) {
      return NextResponse.json(
        {
          error: `Learners have used this lesson (${used.map(([label, n]) => `${n} ${label}`).join(", ")}). Unpublish it instead of deleting it.`,
          dependencyCount: used.reduce((sum, [, n]) => sum + n, 0),
        },
        { status: 409 },
      );
    }

    const chapterCount = await count(db, "chapters", "lesson_id", id);
    if (chapterCount > 0) {
      return NextResponse.json(
        {
          error: `This lesson still has ${chapterCount} ${chapterCount === 1 ? "chapter" : "chapters"}. Delete or move them first.`,
          dependencyCount: chapterCount,
        },
        { status: 409 },
      );
    }

    const { error } = await db.from("lessons").delete().eq("id", id);
    if (error) throw error;

    await writeAdminAuditLog({
      supabase,
      action: "lesson.deleted",
      resourceType: "lesson",
      resourceId: id,
      previousData: lesson,
      metadata: { adminUserId: admin.id },
      ...clientMeta(request),
    });

    return { success: true };
  });
}
