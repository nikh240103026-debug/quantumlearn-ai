/*
 * Small rules shared by the AI tutor page and its API: which lesson a chat
 * is about, and what a chat is called. Plain functions, unit-tested.
 */

const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/i;

/** "/learn/bell-states?x=1" -> "bell-states". Null for anything else. */
export function lessonSlugFromSource(source: unknown): string | null {
  if (typeof source !== "string") return null;
  const match = /^\/learn\/([^/?#]+)\/?(?:[?#].*)?$/.exec(source.trim());
  if (!match) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return SLUG.test(slug) ? slug : null;
}

/** The lesson slug a tutor context points at: lessonSlug first, else the page it came from. */
export function lessonSlugOf(context: Record<string, unknown> | null | undefined): string | null {
  if (!context) return null;
  if (typeof context.lessonSlug === "string" && SLUG.test(context.lessonSlug)) return context.lessonSlug;
  return lessonSlugFromSource(context.source);
}

/** Titles that say nothing about the chat: replaced by the first question. */
const PLACEHOLDER_TITLES = new Set(["", "new conversation", "new ai tutor conversation", "new chat", "untitled"]);

export function isPlaceholderTitle(title: string | null | undefined): boolean {
  return PLACEHOLDER_TITLES.has((title ?? "").trim().toLowerCase());
}

/** A chat's name, from its first question: one line, at most 60 characters, cut at a word. */
export function chatTitleFrom(message: string, max = 60): string {
  const line = message.replace(/\s+/g, " ").trim();
  if (line.length <= max) return line || "New conversation";
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, "")}…`;
}

/** At most `max` characters of a lesson, for the tutor's prompt: cut at a paragraph. */
export function lessonExcerpt(content: string | null | undefined, max = 4000): string {
  const text = (content ?? "").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const paragraph = cut.lastIndexOf("\n\n");
  return `${paragraph > max * 0.5 ? cut.slice(0, paragraph) : cut}\n[…the lesson continues]`;
}
