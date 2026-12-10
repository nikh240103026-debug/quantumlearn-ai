/* eslint-disable @next/next/no-img-element -- YouTube thumbnails, already sized */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen, Play } from "lucide-react";

import { getPlaylist, thumbnail } from "@/lib/lesson-videos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Video lectures", robots: { index: false } };

type Props = { params: Promise<{ slug: string }> };

export default async function PlaylistPage({ params }: Props) {
  const { lesson, videos } = await getPlaylist((await params).slug);
  const base = `/videos/${encodeURIComponent(lesson.slug)}`;
  const channels = new Set(videos.map((video) => video.channel)).size;

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto grid max-w-[1500px] items-start gap-8 px-4 pb-24 pt-6 sm:px-6 lg:grid-cols-[380px_minmax(0,1fr)] lg:px-8">
        <aside className="ql-always-dark rounded-3xl text-white bg-gradient-to-b from-blue-600 via-indigo-900 to-[#0b0f1c] p-6 lg:sticky lg:top-[96px]">
          <Link href="/roadmap#videos" className="inline-flex items-center gap-2 text-sm text-white/85 transition hover:text-white">
            <ArrowLeft size={16} /> All chapters
          </Link>
          {videos[0] && (
            <img src={thumbnail(videos[0].id)} alt="" width={320} height={180} className="mt-5 aspect-video w-full rounded-2xl object-cover shadow-2xl shadow-black/40" />
          )}
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-blue-100">Chapter {lesson.order_index}</p>
          <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight">{lesson.title}</h1>
          <p className="mt-3 text-sm text-white/80">
            {videos.length} {videos.length === 1 ? "video" : "videos"} · {channels} {channels === 1 ? "channel" : "channels"}
          </p>
          <div className="mt-6 grid gap-3">
            {videos[0] && (
              <Link href={`${base}/${videos[0].id}`} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-blue-50">
                <Play size={16} fill="currentColor" /> Start watching
              </Link>
            )}
            <Link href={`/learn/${encodeURIComponent(lesson.slug)}`} className="inline-flex items-center justify-center gap-2 rounded-full bg-white/15 px-5 py-3 text-sm font-semibold transition hover:bg-white/25">
              <BookOpen size={16} /> Chapter notes
            </Link>
          </div>
        </aside>

        <div className="min-w-0">
          {videos.length === 0 ? (
            <p className="rounded-2xl bg-white/[.04] p-10 text-center text-sm text-white/70">No videos for this chapter yet.</p>
          ) : (
            <ol className="space-y-1" aria-label="Playlist">
              {videos.map((video, index) => (
                <li key={video.id}>
                  <Link href={`${base}/${video.id}`} className="group flex items-center gap-3 rounded-2xl p-2.5 transition hover:bg-blue-500/10 sm:gap-5 sm:p-3">
                    <span className="hidden w-6 shrink-0 text-center text-sm text-white/60 sm:block">{index + 1}</span>
                    <span className="relative block w-32 shrink-0 overflow-hidden rounded-xl bg-white/5 sm:w-48">
                      <img src={thumbnail(video.id)} alt="" loading="lazy" width={320} height={180} className="aspect-video w-full object-cover" />
                      <span className="absolute inset-0 grid place-items-center bg-blue-950/50 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Play size={26} fill="currentColor" />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-semibold leading-6 transition group-hover:text-blue-200 sm:text-base">{video.title}</span>
                      <span className="mt-1 block truncate text-xs text-white/70">{video.channel}</span>
                      <span className="mt-1 hidden truncate text-xs text-blue-300 sm:block">{video.topic}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-8 px-3 text-xs leading-5 text-white/60">
            Videos belong to their channels, which are not connected with us and do not endorse us. Playing one uses YouTube under its{" "}
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer" className="underline">Terms of Service</a> and the{" "}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="underline">Google Privacy Policy</a>.
          </p>
        </div>
      </div>
    </main>
  );
}
