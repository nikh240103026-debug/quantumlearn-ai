import { NextResponse, type NextRequest } from "next/server";

import { requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, UUID, readBody, withAdmin } from "@/lib/api-route";
import { RESOURCE_BUCKET, resourceStoragePath } from "@/lib/resource-storage";
import { toSafeHttpUrl } from "@/lib/url-safety";

export const dynamic = "force-dynamic";

/*
 * Admin resource library API.
 *
 * Uses the service-role client after the admin check, for the table and
 * for storage: removing an old file with the admin's own session failed
 * when another admin had uploaded it, and the file stayed forever.
 */

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

const FIELDS =
  "id, title, description, resource_type, topic, chapter, difficulty, resource_url, file_url, author, source_name, tags, metadata, is_published, created_at, updated_at";
const RESOURCE_TYPES = new Set([
  "research_paper",
  "learning_material",
  "technical_reference",
  "innovation_update",
  "document",
  "external_reference",
]);
const DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

function clientMeta(request: Request) {
  return {
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: request.headers.get("user-agent"),
  };
}

function text(value: unknown, name: string, max: number, required = false): string | null {
  if (value === null || value === undefined || value === "") {
    if (required) throw new ApiFailure(`Enter a ${name.toLowerCase()}.`, 400);
    return null;
  }
  if (typeof value !== "string") throw new ApiFailure(`${name} must be text.`, 400);
  const trimmed = value.trim();
  if (!trimmed && required) throw new ApiFailure(`Enter a ${name.toLowerCase()}.`, 400);
  if (trimmed.length > max) throw new ApiFailure(`${name} can be up to ${max.toLocaleString("en-IN")} characters.`, 400);
  return trimmed || null;
}

function link(value: unknown, name: string): string | null {
  const raw = text(value, name, 2048);
  if (!raw) return null;
  if (!toSafeHttpUrl(raw)) throw new ApiFailure(`${name} must be a full http:// or https:// link.`, 400);
  // Stored as typed: a normalised copy would no longer match the stored
  // file link, and the file would look replaced and get removed.
  return raw;
}

function chapterNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (typeof value === "boolean" || !Number.isInteger(number) || number < 1 || number > 10) {
    throw new ApiFailure("Chapter must be a number from 1 to 10.", 400);
  }
  return number;
}

function tagList(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== "string")) {
    throw new ApiFailure("Tags must be a list of words.", 400);
  }
  // Trimmed, without blanks or repeats (case-insensitive).
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of value as string[]) {
    const tag = raw.trim().replace(/\s+/g, " ");
    if (!tag || seen.has(tag.toLowerCase())) continue;
    if (tag.length > 40) throw new ApiFailure("Each tag can be up to 40 characters.", 400);
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  if (tags.length > 20) throw new ApiFailure("Use up to 20 tags.", 400);
  return tags;
}

function oneOf(value: unknown, allowed: Set<string>, message: string): string {
  if (typeof value !== "string" || !allowed.has(value)) throw new ApiFailure(message, 400);
  return value;
}

function resourceId(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value.trim())) throw new ApiFailure("Resource not found.", 404);
  return value.trim();
}

/** Remove an uploaded file unless another resource still points at it. */
async function removeFileIfUnused(db: Db, fileUrl: string | null | undefined) {
  const path = resourceStoragePath(fileUrl);
  if (!path) return;
  const { count, error } = await db.from("resources").select("id", { count: "exact", head: true }).eq("file_url", fileUrl!);
  if (error || (count ?? 0) > 0) return;
  const { error: removeError } = await db.storage.from(RESOURCE_BUCKET).remove([path]);
  if (removeError) console.error("[ADMIN_RESOURCES] file cleanup failed:", removeError);
}

/** GET: every resource, drafts included. */
export async function GET() {
  return withAdmin("ADMIN_RESOURCES_GET", async ({ adminSupabase: db }) => {
    const { data, error } = await db.from("resources").select(FIELDS).order("created_at", { ascending: false });
    if (error) throw error;
    return { resources: data ?? [] };
  });
}

export async function POST(request: NextRequest) {
  return withAdmin("ADMIN_RESOURCES_POST", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const row = {
      title: text(body.title, "Title", 300, true),
      description: text(body.description, "Description", 5000, true),
      resource_type: oneOf(body.resourceType, RESOURCE_TYPES, "Pick a resource type."),
      topic: text(body.topic, "Topic", 120),
      chapter: chapterNumber(body.chapter),
      difficulty: oneOf(body.difficulty, DIFFICULTIES, "Pick a difficulty."),
      resource_url: link(body.resourceUrl, "Link"),
      file_url: link(body.fileUrl, "File link"),
      author: text(body.author, "Author", 200),
      source_name: text(body.sourceName, "Source", 200),
      tags: tagList(body.tags),
      metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {},
      is_published: body.isPublished === true,
    };
    if (!row.resource_url && !row.file_url) throw new ApiFailure("Add a link or upload a file.", 400);

    const { data, error } = await db.from("resources").insert(row).select(FIELDS).single();
    if (error) throw error;

    await writeAdminAuditLog({
      supabase,
      action: "resource.created",
      resourceType: "resource",
      resourceId: data.id,
      newData: data,
      metadata: { adminUserId: admin.id },
      ...clientMeta(request),
    });

    return NextResponse.json({ message: "Resource created.", resource: data }, { status: 201 });
  });
}

export async function PATCH(request: NextRequest) {
  return withAdmin("ADMIN_RESOURCES_PATCH", async ({ supabase, adminSupabase: db, admin }) => {
    const body = await readBody(request);
    const id = resourceId(body.id);

    const { data: previous, error: lookupError } = await db.from("resources").select(FIELDS).eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!previous) throw new ApiFailure("Resource not found. It may have been deleted.", 404);

    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = text(body.title, "Title", 300, true);
    if (body.description !== undefined) updates.description = text(body.description, "Description", 5000, true);
    if (body.resourceType !== undefined) updates.resource_type = oneOf(body.resourceType, RESOURCE_TYPES, "Pick a resource type.");
    if (body.topic !== undefined) updates.topic = text(body.topic, "Topic", 120);
    if (body.chapter !== undefined) updates.chapter = chapterNumber(body.chapter);
    if (body.difficulty !== undefined) updates.difficulty = oneOf(body.difficulty, DIFFICULTIES, "Pick a difficulty.");
    if (body.resourceUrl !== undefined) updates.resource_url = link(body.resourceUrl, "Link");
    if (body.fileUrl !== undefined) updates.file_url = link(body.fileUrl, "File link");
    if (body.author !== undefined) updates.author = text(body.author, "Author", 200);
    if (body.sourceName !== undefined) updates.source_name = text(body.sourceName, "Source", 200);
    if (body.tags !== undefined) updates.tags = tagList(body.tags);
    if (body.metadata !== undefined) {
      if (!body.metadata || typeof body.metadata !== "object" || Array.isArray(body.metadata)) {
        throw new ApiFailure("Metadata must be a JSON object.", 400);
      }
      updates.metadata = body.metadata;
    }
    if (body.isPublished !== undefined) {
      if (typeof body.isPublished !== "boolean") throw new ApiFailure("Published must be true or false.", 400);
      updates.is_published = body.isPublished;
    }
    if (!Object.keys(updates).length) throw new ApiFailure("Nothing to save.", 400);

    // Creating required a link or a file; editing could clear both.
    const nextLink = updates.resource_url !== undefined ? updates.resource_url : previous.resource_url;
    const nextFile = updates.file_url !== undefined ? updates.file_url : previous.file_url;
    if (!nextLink && !nextFile) throw new ApiFailure("Add a link or upload a file.", 400);

    updates.updated_at = new Date().toISOString();
    const { data, error } = await db.from("resources").update(updates).eq("id", id).select(FIELDS).maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiFailure("Resource not found. It may have been deleted.", 404);

    if (previous.file_url && previous.file_url !== data.file_url) await removeFileIfUnused(db, previous.file_url);

    const keys = Object.keys(updates).filter((k) => k !== "updated_at");
    await writeAdminAuditLog({
      supabase,
      action: keys.length === 1 && keys[0] === "is_published"
        ? data.is_published ? "resource.published" : "resource.unpublished"
        : "resource.updated",
      resourceType: "resource",
      resourceId: id,
      previousData: previous,
      newData: data,
      metadata: { adminUserId: admin.id, changed: keys },
      ...clientMeta(request),
    });

    return { message: "Resource updated.", resource: data };
  });
}

/** DELETE ?id=<resource-id>. Learners' saves of it go with it. */
export async function DELETE(request: NextRequest) {
  return withAdmin("ADMIN_RESOURCES_DELETE", async ({ supabase, adminSupabase: db, admin }) => {
    const id = resourceId(request.nextUrl.searchParams.get("id"));

    const { data: existing, error: lookupError } = await db.from("resources").select(FIELDS).eq("id", id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) throw new ApiFailure("Resource not found. It may have been deleted.", 404);

    const { error } = await db.from("resources").delete().eq("id", id);
    if (error) throw error;

    await removeFileIfUnused(db, existing.file_url);

    await writeAdminAuditLog({
      supabase,
      action: "resource.deleted",
      resourceType: "resource",
      resourceId: id,
      previousData: existing,
      metadata: { adminUserId: admin.id },
      ...clientMeta(request),
    });

    return { message: "Resource deleted." };
  });
}
