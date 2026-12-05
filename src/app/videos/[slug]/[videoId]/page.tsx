import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { WatchRoom } from "@/components/learning/WatchRoom";
import { getPlaylist } from "@/lib/lesson-videos";
import { readEntries } from "@/lib/video-notes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch", robots: { index: false } };

type Props = { params: Promise<{ slug: string; videoId: string }> };

export default async function WatchPage({ params }: Props) {
  const { slug, videoId } = await params;
  const { supabase, user, lesson, videos } = await getPlaylist(slug);
  if (!videos.some((video) => video.id === videoId)) notFound();

  const { data, error } = await supabase
    .from("video_notes")
    .select("entries")
    .eq("user_id", user.id)
    .eq("video_id", videoId)
    .maybeSingle();
  if (error) console.error("[VIDEO_NOTES]", error);

  return (
    <WatchRoom
      key={videoId}
      userId={user.id}
      lesson={{ slug: lesson.slug, title: lesson.title, number: lesson.order_index }}
      videos={videos}
      videoId={videoId}
      // null: couldn't be read, so nothing may overwrite what is stored.
      saved={error ? null : readEntries(data?.entries)}
    />
  );
}
