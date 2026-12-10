/*
 * Comments and doubts on a Masterclass lecture, as the API sends them.
 * Pure helpers only, so the browser and the tests can use them.
 */

export const COMMENT_MAX = 1000;
/** Posts (comments, doubts and replies) per person per hour. */
export const COMMENT_RATE = 20;

export type CommentKind = "comment" | "doubt";

export type LectureComment = {
  id: string;
  parentId: string | null;
  /** Seconds into the video, or null. */
  t: number | null;
  kind: CommentKind;
  body: string;
  name: string;
  /** Written by an admin or tutor. */
  team: boolean;
  mine: boolean;
  resolved: boolean;
  /** Only admins are sent hidden comments. */
  hidden: boolean;
  reported: boolean;
  createdAt: string;
};

export type CommentThread = LectureComment & { replies: LectureComment[] };

/**
 * Top-level comments in video order (those with no time last, newest first
 * among them), each with its replies oldest first. Replies whose comment
 * isn't in the list are dropped.
 */
export function toThreads(comments: LectureComment[]): CommentThread[] {
  const top = comments.filter((comment) => !comment.parentId);
  const byId = new Map(top.map((comment) => [comment.id, { ...comment, replies: [] as LectureComment[] }]));
  for (const reply of comments) {
    if (reply.parentId) byId.get(reply.parentId)?.replies.push(reply);
  }
  const threads = [...byId.values()];
  for (const thread of threads) thread.replies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return threads.sort((a, b) => {
    if (a.t === null || b.t === null) return a.t === b.t ? b.createdAt.localeCompare(a.createdAt) : a.t === null ? 1 : -1;
    return a.t - b.t || a.createdAt.localeCompare(b.createdAt);
  });
}

/** "just now", "5 min ago", "3 h ago", "2 d ago", then the date. */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (!Number.isFinite(seconds) || seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Up to two letters for an avatar. */
export function initials(name: string): string {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]);
  return (letters.join("") || "?").toUpperCase();
}
