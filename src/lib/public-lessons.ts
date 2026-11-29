import "server-only";

import { createClient } from "@supabase/supabase-js";

import { splitMarkdown } from "@/lib/languages";

/*
 * Published lessons for signed-out visitors. Uses the public key and no
 * cookies, so these pages can be cached.
 */
function publicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}

export type PublicLesson = {
  slug: string;
  title: string;
  description: string | null;
  duration_minutes: number | null;
  updated_at: string | null;
  course_id: string;
};

/** Throws on failure, so a cached page is kept instead of an empty one. */
export async function getPublicCourses() {
  const client = publicClient();
  const [courses, lessons] = await Promise.all([
    client.from("courses").select("id, title, description").eq("is_published", true).order("created_at"),
    client
      .from("lessons")
      .select("slug, title, description, duration_minutes, updated_at, course_id")
      .eq("is_published", true)
      .order("order_index"),
  ]);
  if (courses.error) throw new Error(courses.error.message);
  if (lessons.error) throw new Error(lessons.error.message);

  return courses.data.map((course) => ({
    ...course,
    lessons: (lessons.data as PublicLesson[]).filter((lesson) => lesson.course_id === course.id),
  }));
}

const PREVIEW_LENGTH = 4000;

export async function getLessonPreview(slug: string) {
  const { data, error } = await publicClient()
    .from("lessons")
    .select("slug, title, description, content, duration_minutes, updated_at")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const parts = splitMarkdown(data.content ?? "");
  const shown: string[] = [];
  let length = 0;
  for (const part of parts) {
    // Always show something, but never the whole of a longer lesson.
    if (shown.length && (length + part.length > PREVIEW_LENGTH || shown.length === parts.length - 1)) break;
    shown.push(part);
    length += part.length;
  }

  return { ...data, content: shown.join("\n"), complete: shown.length === parts.length };
}
