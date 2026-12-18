import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { BUILT_IN_AS_OF, BUILT_IN_VIDEOS } from "@/data/masterclassVideos";
import { ApiFailure } from "@/lib/api-route";
import {
  isFreeLecture,
  type Chapter,
  type LectureProgress,
  type MasterclassVideo,
} from "@/lib/masterclass";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

type Row = Record<string, unknown>;

export function readChapters(value: unknown): Chapter[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const chapter = item as Partial<Chapter> | null;
    if (!chapter || typeof chapter.title !== "string" || typeof chapter.t !== "number" || !Number.isFinite(chapter.t)) return [];
    return [{ t: Math.max(0, Math.floor(chapter.t)), title: chapter.title.slice(0, 120) }];
  });
}

function toVideo(row: Row): MasterclassVideo {
  return {
    code: String(row.code),
    youtubeId: String(row.youtube_id),
    durationSeconds: typeof row.duration_seconds === "number" ? row.duration_seconds : null,
    chapters: readChapters(row.chapters),
  };
}

const BUILT_IN = new Map(BUILT_IN_VIDEOS.map((video) => [video.code, video]));
const BUILT_IN_TIME = Date.parse(BUILT_IN_AS_OF);

/**
 * Whether a masterclass_videos row decides a lecture. Every row does, except
 * one for a built-in lecture saved before the built-in list last changed: that
 * row holds an older upload, so the built-in video wins.
 */
export function rowCounts(row: { code?: unknown; updated_at?: unknown }): boolean {
  if (!BUILT_IN.has(String(row.code))) return true;
  const saved = Date.parse(String(row.updated_at ?? ""));
  return !Number.isFinite(saved) || saved >= BUILT_IN_TIME;
}

/**
 * Lecture videos by code, published or not. Read with the server's key, so an
 * unpublished row is seen (and hides the lecture). null if it can't be read.
 */
async function readVideoRows(code?: string): Promise<Row[] | null> {
  let query = createSupabaseAdminClient().from("masterclass_videos").select("code, youtube_id, duration_seconds, chapters, published, updated_at");
  if (code) query = query.eq("code", code);
  const { data, error } = await query;
  if (error) {
    // PGRST205 / 42P01: the migration hasn't run yet, which is expected.
    if (error.code !== "PGRST205" && error.code !== "42P01") console.error("[MASTERCLASS] videos:", error);
    return null;
  }
  return ((data ?? []) as Row[]).filter(rowCounts);
}

/**
 * Published lecture videos by code. Never throws. The videos already on the
 * channel (data/masterclassVideos.ts) count as published unless the table has
 * a newer row for that lecture (see rowCounts), so an admin can replace or
 * unpublish any of them.
 */
export async function getVideos(): Promise<Map<string, MasterclassVideo>> {
  const videos = new Map(BUILT_IN);
  for (const row of (await readVideoRows()) ?? []) {
    const code = String(row.code);
    if (row.published === false) videos.delete(code);
    else videos.set(code, toVideo(row));
  }
  return videos;
}

export async function getVideo(code: string): Promise<MasterclassVideo | null> {
  const [row] = (await readVideoRows(code)) ?? [];
  if (row) return row.published === false ? null : toVideo(row);
  return BUILT_IN.get(code) ?? null;
}

/** Buyers, staff and licensed college members. False if it can't be checked. */
export async function hasPass(userId: string): Promise<boolean> {
  const { data, error } = await createSupabaseAdminClient().rpc("has_masterclass", { p_user_id: userId });
  if (error) {
    console.error("[MASTERCLASS] pass:", error);
    return false;
  }
  return data === true;
}

/**
 * Can this learner use the quiz, lab exercise and progress of this lecture?
 * Like paid courses, nothing is locked until an admin puts the pass on sale.
 */
export async function canUseExtras(userId: string, code: string): Promise<boolean> {
  if (isFreeLecture(code)) return true;
  const [pass, product] = await Promise.all([hasPass(userId), getPassProduct()]);
  return pass || !product;
}

/** For pages: whether the extras are open at all, and whether this learner has the pass. */
export async function getAccess(userId: string | null) {
  const [pass, product] = await Promise.all([userId ? hasPass(userId) : false, getPassProduct()]);
  return { pass, product, open: pass || !product };
}

export async function requireExtras(userId: string, code: string) {
  if (!(await canUseExtras(userId, code))) {
    throw new ApiFailure("Quizzes, lab exercises and progress are part of the Quantum Lab Masterclass pass.", 402, {
      premium: { kind: "masterclass", reason: `${code} is part of the Masterclass pass.` },
    });
  }
}

function toProgress(row: Row): LectureProgress {
  return {
    code: String(row.code),
    watched: Boolean(row.watched_at),
    quizBest: typeof row.quiz_best === "number" ? row.quiz_best : null,
    quizTotal: typeof row.quiz_total === "number" ? row.quiz_total : null,
    quizPassed: Boolean(row.quiz_passed_at),
    labPassed: Boolean(row.lab_passed_at),
  };
}

export const PROGRESS_COLUMNS = "code, watched_at, quiz_best, quiz_total, quiz_attempts, quiz_passed_at, lab_attempts, lab_passed_at";

/** The learner's own progress, read with their session (RLS: own rows only). */
export async function getProgress(supabase: SupabaseClient, userId: string): Promise<Map<string, LectureProgress>> {
  const { data, error } = await supabase.from("masterclass_progress").select(PROGRESS_COLUMNS).eq("user_id", userId);
  if (error) {
    console.error("[MASTERCLASS] progress:", error);
    return new Map();
  }
  return new Map(((data ?? []) as Row[]).map((row) => [String(row.code), toProgress(row)]));
}

export type PassProduct = { id: string; kind: "premium" | "pro" | "masterclass"; title: string; amount_paise: number; days: number | null };

const UNLOCKS: PassProduct["kind"][] = ["premium", "pro", "masterclass"];

/** What on sale opens the Masterclass, cheapest plan first: Premium, Premium Pro, or the older pass. */
export async function getPassProduct(): Promise<PassProduct | null> {
  const { data, error } = await createSupabaseAdminClient()
    .from("products")
    .select("id, kind, title, amount_paise, days")
    .in("kind", UNLOCKS)
    .eq("active", true)
    .order("amount_paise");
  if (error) console.error("[MASTERCLASS] product:", error);
  const rows = (data ?? []) as PassProduct[];
  return rows.sort((a, b) => UNLOCKS.indexOf(a.kind) - UNLOCKS.indexOf(b.kind))[0] ?? null;
}
