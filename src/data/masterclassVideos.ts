/*
 * Lecture videos that count as published without a database row. Empty here:
 * this repository is public and the uploaded lectures are unlisted, so their
 * ids belong in masterclass_videos (Admin, Masterclass), not in code.
 */
import type { MasterclassVideo } from "@/lib/masterclass";

/** When this list last changed. Older database rows for these lectures are ignored. */
export const BUILT_IN_AS_OF = "2026-11-30T00:00:00Z";

export const BUILT_IN_VIDEOS: readonly MasterclassVideo[] = [];
