import { BUILT_IN_VIDEOS } from "@/data/masterclassVideos";
import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, readBody, unwrap, withAdmin } from "@/lib/api-route";
import { ALL_LECTURES, isLectureCode, parseChapters, youtubeIdFrom } from "@/lib/masterclass";
import { hasContent } from "@/lib/masterclass-grading";
import { readChapters, rowCounts } from "@/lib/masterclass-server";

export const dynamic = "force-dynamic";

// GET: every lecture, with its video if it has one. A lecture with no row
// (or only a row older than the built-in list) uses its built-in video
// (data/masterclassVideos.ts), as the site does.
export async function GET() {
  return withAdmin("ADMIN_MASTERCLASS", async ({ adminSupabase: db }) => {
    const rows = unwrap(await db.from("masterclass_videos").select("code, youtube_id, duration_seconds, chapters, published, updated_at")) ?? [];
    const videos = new Map(rows.filter(rowCounts).map((row) => [row.code, row]));
    return {
      lectures: ALL_LECTURES.map((lecture) => {
        const row = videos.get(lecture.code);
        const builtIn = BUILT_IN_VIDEOS.find((video) => video.code === lecture.code);
        return {
          code: lecture.code,
          title: lecture.title,
          module: lecture.module,
          level: lecture.level,
          hasQuiz: hasContent(lecture.code),
          video: row
            ? { youtubeId: row.youtube_id, durationSeconds: row.duration_seconds, chapters: readChapters(row.chapters), published: row.published, updatedAt: row.updated_at }
            : builtIn
              ? { youtubeId: builtIn.youtubeId, durationSeconds: builtIn.durationSeconds, chapters: builtIn.chapters, published: true, updatedAt: null, builtIn: true }
              : null,
        };
      }),
    };
  });
}

/** "8:49", "1:02:03" or a number of seconds. */
function seconds(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const text = String(value).trim();
  const parts = text.split(":").map(Number);
  if (!/^\d+(:\d{1,2}){0,2}$/.test(text) || parts.some((part) => !Number.isInteger(part))) {
    throw new ApiFailure("Length must look like 8:49.", 400);
  }
  const total = parts.reduce((sum, part) => sum * 60 + part, 0);
  if (total < 1 || total > 36000) throw new ApiFailure("Length must be between 1 second and 10 hours.", 400);
  return total;
}

/** YouTube's oEmbed answers 401 when embedding is off and 404 for private or missing videos. */
async function checkEmbeddable(id: string) {
  let status: number;
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
    status = (await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) })).status;
  } catch {
    return; // YouTube unreachable: don't block saving.
  }
  if (status === 401 || status === 403) throw new ApiFailure("This video doesn't allow embedding. Turn on \"Allow embedding\" in YouTube Studio.", 400);
  if (status === 400 || status === 404) throw new ApiFailure("YouTube can't find this video. Check the link, and that it is Public or Unlisted, not Private.", 400);
}

// PUT { code, youtube, length, chapters, published }: add or change a lecture's video.
export async function PUT(request: Request) {
  return withAdmin("ADMIN_MASTERCLASS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    if (!isLectureCode(body.code) || !ALL_LECTURES.some((lecture) => lecture.code === body.code)) throw new ApiFailure("Unknown lecture.", 400);
    const youtubeId = youtubeIdFrom(typeof body.youtube === "string" ? body.youtube : "");
    if (!youtubeId) throw new ApiFailure("Paste a YouTube link or video id.", 400);
    await checkEmbeddable(youtubeId);

    const row = {
      code: body.code,
      youtube_id: youtubeId,
      duration_seconds: seconds(body.length),
      chapters: parseChapters(typeof body.chapters === "string" ? body.chapters.slice(0, 10000) : ""),
      published: body.published !== false,
    };
    unwrap(await db.from("masterclass_videos").upsert(row));
    await writeAdminAuditLog({ supabase, action: "masterclass.video_saved", resourceType: "masterclass_video", resourceId: row.code, newData: row });
    return { youtubeId };
  });
}

// DELETE { code }: the lecture goes back to "coming soon".
export async function DELETE(request: Request) {
  return withAdmin("ADMIN_MASTERCLASS", async ({ adminSupabase: db, supabase }) => {
    const { code } = await readBody(request);
    if (!isLectureCode(code)) throw new ApiFailure("Unknown lecture.", 400);
    unwrap(await db.from("masterclass_videos").delete().eq("code", code));
    await writeAdminAuditLog({ supabase, action: "masterclass.video_removed", resourceType: "masterclass_video", resourceId: code });
  });
}
