import { NextResponse } from "next/server";

import { adminErrorResponse, requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, dateField, idField, readBody, textField, unwrap } from "@/lib/api-route";

export const dynamic = "force-dynamic";

function optional(value: unknown, name: string, max: number): string | null {
  return typeof value === "string" && value.trim() ? textField(value, name, max) : null;
}

function youtubeId(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const match = /(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|^)([A-Za-z0-9_-]{11})(?:$|[?&#/])/.exec(value.trim());
  if (!match) throw new ApiFailure("Enter a YouTube link or video ID.", 400);
  return match[1];
}

async function handle(run: (auth: Awaited<ReturnType<typeof requireAdminApi>>) => Promise<unknown>) {
  try {
    return NextResponse.json((await run(await requireAdminApi())) ?? { ok: true });
  } catch (error) {
    if (error instanceof ApiFailure) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return adminErrorResponse(error, "Unable to save.", "[CONTENT_TRUST]");
  }
}

export async function GET() {
  return handle(async ({ adminSupabase }) => {
    const [lessons, editorial, corrections] = await Promise.all([
      adminSupabase.from("lessons").select("id, title").order("order_index").limit(1000),
      adminSupabase.from("lesson_editorial").select("*").limit(1000),
      adminSupabase.from("content_corrections").select("*").order("corrected_on", { ascending: false }).limit(200),
    ]);
    return {
      lessons: unwrap(lessons),
      editorial: unwrap(editorial),
      corrections: unwrap(corrections),
    };
  });
}

// PUT: save one lesson's sources.
export async function PUT(request: Request) {
  return handle(async ({ adminSupabase, supabase }) => {
    const body = await readBody(request);
    const row = {
      lesson_id: idField(body.lesson_id),
      author: optional(body.author, "Author", 120),
      reviewer: optional(body.reviewer, "Reviewer", 120),
      reviewer_title: optional(body.reviewer_title, "Reviewer title", 160),
      reviewed_on: dateField(body.reviewed_on),
      sources: optional(body.sources, "Sources", 4000),
      youtube_id: youtubeId(body.youtube_id),
      updated_at: new Date().toISOString(),
    };
    unwrap(await adminSupabase.from("lesson_editorial").upsert(row));
    await writeAdminAuditLog({
      supabase,
      action: "lesson_editorial.saved",
      resourceType: "lesson",
      resourceId: row.lesson_id,
      newData: row,
    });
  });
}

// POST: publish a correction. DELETE ?id=: remove one.
export async function POST(request: Request) {
  return handle(async ({ adminSupabase }) => {
    const body = await readBody(request);
    unwrap(
      await adminSupabase.from("content_corrections").insert({
        place: textField(body.place, "Place", 160),
        description: textField(body.description, "Description", 2000),
      }),
    );
  });
}

export async function DELETE(request: Request) {
  return handle(async ({ adminSupabase }) => {
    const id = idField(new URL(request.url).searchParams.get("id"));
    unwrap(await adminSupabase.from("content_corrections").delete().eq("id", id));
  });
}
