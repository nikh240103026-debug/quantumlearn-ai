/* eslint-disable @next/next/no-img-element -- YouTube thumbnails, already sized */
"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight } from "lucide-react";

import { VideoNotes } from "@/components/learning/VideoNotes";
import type { LessonVideo } from "@/data/lessonVideos";
import type { NoteEntry } from "@/lib/video-notes";
import { loadYouTubeApi, type YTPlayer } from "@/lib/youtube-player";

type Props = {
  userId: string;
  lesson: { slug: string; title: string; number: number };
  videos: LessonVideo[];
  videoId: string;
  saved: NoteEntry[] | null;
};

/** Playlist on the left, the video in the middle, notes on the right. */
export function WatchRoom({ userId, lesson, videos, videoId, saved }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);

  const index = videos.findIndex((item) => item.id === videoId);
  const video = videos[index];
  const base = `/videos/${encodeURIComponent(lesson.slug)}`;

  // The YouTube API takes over the iframe, so React doesn't own it.
  useEffect(() => {
    const box = mount.current;
    if (!box) return;
    let active = true;

    const frame = document.createElement("iframe");
    frame.src = `https://www.youtube-nocookie.com/embed/${videoId}?${new URLSearchParams({ autoplay: "1", enablejsapi: "1", playsinline: "1", rel: "0", origin: window.location.origin })}`;
    frame.title = `Video: ${video.title}`;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.className = "h-full w-full";
    frame.style.border = "0";
    box.replaceChildren(frame);

    loadYouTubeApi()
      .then((YT) => {
        if (!active) return;
        const created: YTPlayer = new YT.Player(frame, { events: { onReady: () => { if (active) player.current = created; } } });
      })
      // The video still plays; notes just have no time.
      .catch((error) => console.warn(error));

    return () => {
      active = false;
      player.current = null;
      box.replaceChildren();
    };
  }, [videoId, video.title]);

  return (
    <main className="min-h-screen bg-[#05070d] text-white lg:h-[calc(100dvh-73px)] lg:min-h-0 lg:overflow-hidden">
      <div className="grid gap-3 p-3 lg:h-full lg:grid-cols-[180px_minmax(0,1fr)_360px] xl:grid-cols-[200px_minmax(0,1fr)_440px]">
        <nav aria-label="Playlist" className="order-3 min-h-0 rounded-2xl bg-white/[.04] p-2 lg:order-1 lg:overflow-y-auto">
          <Link href={base} className="flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-semibold text-blue-200 transition hover:bg-white/5">
            <ArrowLeft size={14} className="shrink-0" /> Chapter {lesson.number}
          </Link>
          <ol className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">
            {videos.map((item, position) => (
              <li key={item.id}>
                <Link
                  href={`${base}/${item.id}`}
                  aria-current={item.id === videoId ? "page" : undefined}
                  className={`block rounded-xl p-1.5 transition ${item.id === videoId ? "bg-blue-600" : "hover:bg-blue-500/15"}`}
                >
                  <img src={thumbnailUrl(item.id)} alt="" loading="lazy" width={320} height={180} className="aspect-video w-full rounded-lg object-cover" />
                  <span className="mt-1.5 line-clamp-2 px-1 pb-1 text-xs font-medium leading-4">{position + 1}. {item.topic}</span>
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <section className="order-1 min-h-0 min-w-0 lg:order-2 lg:overflow-y-auto">
          <div ref={mount} className="ql-always-dark aspect-video min-h-[200px] w-full overflow-hidden rounded-2xl bg-black" />
          <h1 className="mt-4 px-1 text-lg font-semibold leading-7 sm:text-xl">{video.title}</h1>
          <p className="mt-1 px-1 text-sm text-white/70">
            {video.channel} ·{" "}
            <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer" className="text-blue-300 hover:text-blue-200">Watch on YouTube</a>
          </p>
          <div className="mt-4 flex flex-wrap gap-2 pb-4">
            {index > 0 && (
              <Link href={`${base}/${videos[index - 1].id}`} className={chip}><ChevronLeft size={16} /> Previous</Link>
            )}
            {index < videos.length - 1 && (
              <Link href={`${base}/${videos[index + 1].id}`} className={chip}>Next <ChevronRight size={16} /></Link>
            )}
            <Link href={`/learn/${encodeURIComponent(lesson.slug)}`} className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold transition hover:bg-blue-500">
              <BookOpen size={16} /> Chapter notes
            </Link>
          </div>
        </section>

        <VideoNotes
          userId={userId}
          videoId={videoId}
          saved={saved}
          getTime={() => player.current?.getCurrentTime() ?? null}
          seek={(seconds) => {
            player.current?.seekTo(seconds, true);
            player.current?.playVideo();
          }}
        />
      </div>
    </main>
  );
}

const chip = "inline-flex items-center gap-1 rounded-full bg-white/[.08] px-4 py-2 text-sm transition hover:bg-white/[.16]";
const thumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
