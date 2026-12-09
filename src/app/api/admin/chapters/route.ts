import { NextResponse, type NextRequest } from "next/server";

import { requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";

export const dynamic = "force-dynamic";

/*
 * Admin chapters API. A chapter belongs to a lesson.
 *
 * Reads and writes use the service-role client after the admin check.
 * The list leaves out `content`; the editor loads one chapter with `?id=`.
 */

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

const LIST_FIELDS =
  "id, lesson_id, title, slug, description, order_index, is_published, created_at, updated_at, lessons ( id, title, slug, course_id )";
const FULL_FIELDS = "id, lesson_id, title, slug, description, content, order_index, is_published, created_at, updated_at";
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_CONTENT = 500_000;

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
  if (!title) throw new ApiFailure("Enter a chapter title.", 400);
  if (title.length > 160) throw new ApiFailure("Chapter title can be up to 160 characters.", 400);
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

function cleanBoolean(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw new ApiFailure(`${name} must be true or false.`, 400);
  return value;
}

async function assertLesson(db: Db, lessonId: string) {
  const { data, error } = await db.from("lessons").select("id").eq("id", lessonId).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiFailure("The selected lesson no longer exists.", 404);
}

async function assertFree(db: Db, lessonId: string, column: "slug" | "order_index", value: string | number, exceptId?: string) {
  let query = db.from("chapters").select("id, title").eq("lesson_id", lessonId).eq(column, value).limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data, error } = await query;
  if (error) throw error;
  if (data?.length) {
    throw new ApiFailure(
      column === "slug"
        ? `"${data[0].title}" already uses this slug in this lesson.`
        : `Order ${value} is already used by "${data[0].title}" in this lesson.`,
      409,
    );
  }
}

async function nextOrder(db: Db, lessonId: string): Promise<number> {
  const { data, error } = await db
    .from("chapters")
    .select("order_index")
    .eq("lesson_id", lessonId)
    .order("order_index", { ascending: false })
    .limit(1);
  if (error) throw error;
  return (data?.[0]?.order_index ?? 0) + 1;
}

/*
 * Learner progress is stored per lesson (user_progress has no chapter
 * column). The old guard filtered user_progress.chapter_id, got a
 * "column does not exist" error, treated that as "no progress" and so
 * never blocked anything. Check the chapter's lesson instead.
 */
async function lessonProgress(db: Db, lessonId: string): Promise<number> {
  const { count, error } = await db
    .from("user_progress")
    .select("id", { count: "exact", head: true })
    .eq("lesson_id", lessonId);
  if (error) throw error;
  return count ?? 0;
}

function conflict(error: { code?: string }): never {
  if (error.code === "23505") throw new ApiFailure("Another chapter in this lesson already uses this slug or order.", 409);
  throw error;
}

export async function GET(request: NextRequest) {
  return withAdmin("ADMIN_CHAPTERS_GET", async ({ adminSupabase: db }) => {
    const params = request.nextUrl.searchParams;

    const oneId = params.get("id");
    if (oneId) {
      const id = uuid(oneId, "Chapter not found.");
      const { data, error } = await db.from("chapters").select(FULL_FIELDS).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw new ApiFailure("Chapter not found. It may have been deleted.", 404);
      return { chapter: data, lessonProgressCount: await lessonProgress(db, data.lesson_id) };
    }

    const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(params.get("pageSize")) || 25)));
    const pattern = searchPattern(params.get("search"));
    const lessonId = params.get("lessonId")?.trim() ?? "";
    const published = params.get("published");
    const searchFilter = pattern ? `title.ilike.${pattern},slug.ilike.${pattern},description.ilike.${pattern}` : "";
    if (lessonId && !UUID.test(lessonId)) throw new ApiFailure("Lesson not found.", 404);

    let query = db.from("chapters").select(LIST_FIELDS, { count: "exact" });
    if (lessonId) query = query.eq("lesson_id", lessonId);
    if (published === "true" || published === "false") query = query.eq("is_published", published === "true");
    if (searchFilter) query = query.or(searchFilter);

    const from = (page - 1) * pageSize;
    const { data, error, count } = await query
      .order("lesson_id", { ascending: true })
      .order("order_index", { ascending: true })
      .order("id")
      .range(from, from + pageSize - 1);
    if (error) throw error;

    const countFor = async (value: boolean) => {
      let q = db.from("chapters").select("id", { count: "exact", head: true }).eq("is_published", value);
      if (lessonId) q = q.eq("lesson_id", lessonId);
      if (searchFilter) q = q.or(searchFilter);
      const { count: n, error: e } = await q;
      if (e) throw e;
      return n ?? 0;
    };
    const [publishedCount, draftCount] = await Promise.all([countFor(true), countFor(false)]);

    return {
      chapters: data ?? [],
      counts: { all: publishedCount + draftCount, published: publishedCount, draft: draftCount },
      nextOrder: lessonId ? await nextOrder(db, lessonId) : null,
      pagination: { page, pageSize, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / pageSize) },
    };
  });
}

export async function POST(request: NextRequest) {
  return withAdmin("ADMIN_CHAPTERS_POST", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const lessonId = uuid(body.lessonId, "Pick a lesson for this chapter.");
    const title = cleanTitle(body.title);
    const slug = cleanSlug(body.slug || title);

    await assertLesson(db, lessonId);
    await assertFree(db, lessonId, "slug", slug);
    const orderIndex = body.orderIndex === undefined || body.orderIndex === null || body.orderIndex === ""
      ? await nextOrder(db, lessonId)
      : cleanOrder(body.orderIndex);
    await assertFree(db, lessonId, "order_index", orderIndex);

    const { data: chapter, error } = await db
      .from("chapters")
      .insert({
        lesson_id: lessonId,
        title,
        slug,
        description: cleanText(body.description, "Description", 5000),
        content: cleanText(body.content, "Chapter content", MAX_CONTENT, false),
        order_index: orderIndex,
        is_published: body.isPublished === undefined ? false : cleanBoolean(body.isPublished, "Published"),
      })
      .select(FULL_FIELDS)
      .single();
    if (error) conflict(error);

    await writeAdminAuditLog({
      supabase,
      action: "chapter.created",
      resourceType: "chapter",
      resourceId: chapter!.id,
      newData: { ...chapter!, content: undefined, content_length: chapter!.content?.length ?? 0 },
      metadata: { adminUserId: admin.id, lessonId },
      ...clientMeta(request),
    });

    return NextResponse.json({ chapter }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withAdmin("ADMIN_CHAPTERS_PATCH", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = uuid(body.id, "Chapter not found.");

    const { data: previous, error: lookupError } = await db.from("chapters").select(FULL_FIELDS).eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!previous) throw new ApiFailure("Chapter not found. It may have been deleted.", 404);

    const updates: Record<string, unknown> = {};
    if (body.lessonId !== undefined) updates.lesson_id = uuid(body.lessonId, "Pick a lesson for this chapter.");
    if (body.title !== undefined) updates.title = cleanTitle(body.title);
    if (body.slug !== undefined) updates.slug = cleanSlug(body.slug);
    if (body.description !== undefined) updates.description = cleanText(body.description, "Description", 5000);
    if (body.content !== undefined) updates.content = cleanText(body.content, "Chapter content", MAX_CONTENT, false);
    if (body.orderIndex !== undefined) updates.order_index = cleanOrder(body.orderIndex);
    if (body.isPublished !== undefined) updates.is_published = cleanBoolean(body.isPublished, "Published");

    for (const key of Object.keys(updates)) {
      if (updates[key] === (previous as Record<string, unknown>)[key]) delete updates[key];
    }
    if (!Object.keys(updates).length) return { chapter: previous, unchanged: true };

    const nextLesson = (updates.lesson_id as string | undefined) ?? previous.lesson_id;
    if (updates.lesson_id !== undefined) await assertLesson(db, nextLesson);
    if (updates.slug !== undefined || updates.lesson_id !== undefined) {
      await assertFree(db, nextLesson, "slug", (updates.slug as string | undefined) ?? previous.slug, id);
    }
    if (updates.order_index !== undefined || updates.lesson_id !== undefined) {
      await assertFree(db, nextLesson, "order_index", (updates.order_index as number | undefined) ?? previous.order_index, id);
    }

    updates.updated_at = new Date().toISOString();
    const { data: chapter, error } = await db.from("chapters").update(updates).eq("id", id).select(FULL_FIELDS).maybeSingle();
    if (error) conflict(error);
    if (!chapter) throw new ApiFailure("Chapter not found. It may have been deleted.", 404);

    const keys = Object.keys(updates).filter((k) => k !== "updated_at");
    const strip = (row: typeof previous) => ({ ...row, content: undefined, content_length: row.content?.length ?? 0 });
    await writeAdminAuditLog({
      supabase,
      action: keys.length === 1 && keys[0] === "is_published"
        ? chapter.is_published ? "chapter.published" : "chapter.unpublished"
        : "chapter.updated",
      resourceType: "chapter",
      resourceId: id,
      previousData: strip(previous),
      newData: strip(chapter),
      metadata: { adminUserId: admin.id, changed: keys },
      ...clientMeta(request),
    });

    return { chapter };
  });
}

/*
 * DELETE { id, force? }
 *
 * Blocked while learners have progress in the chapter's lesson, unless
 * the admin confirms with `force` (the confirm dialog asks them to type
 * the chapter slug). Progress rows themselves are per lesson and stay.
 */
export async function DELETE(request: NextRequest) {
  return withAdmin("ADMIN_CHAPTERS_DELETE", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = uuid(body.id, "Chapter not found.");

    const { data: chapter, error: lookupError } = await db
      .from("chapters")
      .select("id, lesson_id, title, slug, order_index, is_published")
      .eq("id", id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!chapter) throw new ApiFailure("Chapter not found. It may have been deleted.", 404);

    const progress = await lessonProgress(db, chapter.lesson_id);
    if (progress > 0 && body.force !== true) {
      return NextResponse.json(
        {
          error: `${progress} ${progress === 1 ? "learner has" : "learners have"} progress in this chapter's lesson. Unpublish the chapter instead, or confirm to delete it anyway.`,
          dependencyCount: progress,
          canForce: true,
        },
        { status: 409 },
      );
    }

    const { error } = await db.from("chapters").delete().eq("id", id);
    if (error) throw error;

    await writeAdminAuditLog({
      supabase,
      action: "chapter.deleted",
      resourceType: "chapter",
      resourceId: id,
      previousData: chapter,
      metadata: { adminUserId: admin.id, lessonProgress: progress, forced: progress > 0 },
      ...clientMeta(request),
    });

    return { success: true };
  });
}
