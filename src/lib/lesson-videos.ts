import "server-only";

import { redirect, notFound } from "next/navigation";

import { LESSON_VIDEOS, type LessonVideo } from "@/data/lessonVideos";
import { ageBlocks, getAgeStatus } from "@/lib/age-gate";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { signInPath } from "@/lib/return-to";

/** The signed-in learner's view of one chapter's playlist. */
export async function getPlaylist(slug: string) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(signInPath(`/videos/${encodeURIComponent(slug)}`));
  if (ageBlocks(await getAgeStatus(user.id))) redirect("/age-check");

  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, title, slug, order_index")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (!lesson) notFound();

  const { data: editorial } = await supabase.from("lesson_editorial").select("youtube_id").eq("lesson_id", lesson.id).maybeSingle();

  // An administrator's own choice comes first.
  const picked: string | null = editorial?.youtube_id ?? null;
  const listed = LESSON_VIDEOS[lesson.slug] ?? [];
  const videos: LessonVideo[] = picked
    ? [
        listed.find((video) => video.id === picked) ?? { id: picked, title: lesson.title, channel: "YouTube", topic: lesson.title },
        ...listed.filter((video) => video.id !== picked),
      ]
    : listed;

  return { supabase, user, lesson, videos };
}

export const thumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
