"use client";

import { useCallback, useRef, useState } from "react";
import { ListVideo } from "lucide-react";

import { VideoNotes } from "@/components/learning/VideoNotes";
import { LectureComments } from "@/components/masterclass/LectureComments";
import { useLectureShell } from "@/components/masterclass/LectureShell";
import { MasterclassPlayer, type Marker } from "@/components/masterclass/MasterclassPlayer";
import { callApi } from "@/components/ui/useApi";
import { clock, type Chapter } from "@/lib/masterclass";
import { railTarget } from "@/lib/masterclass-sections";
import type { NoteEntry } from "@/lib/video-notes";

type Props = {
  userId: string;
  code: string;
  title: string;
  youtubeId: string;
  chapters: Chapter[];
  durationSeconds: number | null;
  saved: NoteEntry[] | null;
  /** Report "watched" (only when progress is kept for this learner). */
  track: boolean;
  watched: boolean;
  next?: { href: string; title: string };
};

const WATCHED_SHARE = 0.9;

/** The lecture video, its chapters, comments and doubts, and notes that take the video's time. */
export function LectureRoom({ userId, code, title, youtubeId, chapters, durationSeconds, saved, track, watched, next }: Props) {
  const { playerRef } = useLectureShell();
  const reported = useRef(watched || !track);
  const [now, setNow] = useState(0);
  const [markers, setMarkers] = useState<Marker[]>([]);

  const report = useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    callApi(`/api/masterclass/${code}/watched`, "POST").catch(() => {
      reported.current = false;
    });
  }, [code]);

  const onSecond = useCallback(
    (time: number, length: number) => {
      setNow(time);
      if (length > 0 && time / length >= WATCHED_SHARE) report();
    },
    [report],
  );

  const getTime = useCallback(() => playerRef.current?.getTime() ?? null, [playerRef]);
  const seek = useCallback((seconds: number) => playerRef.current?.seek(seconds, true), [playerRef]);

  const current = chapters.reduce((found, chapter, index) => (chapter.t <= now ? index : found), -1);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-4">
        <div {...railTarget("video")} className="scroll-mt-24 rounded-2xl">
          <MasterclassPlayer
            youtubeId={youtubeId}
            title={title}
            chapters={chapters}
            durationHint={durationSeconds}
            markers={markers}
            nextHref={next?.href}
            nextTitle={next?.title}
            onSecond={onSecond}
            onEnded={report}
          />
        </div>

        {chapters.length > 0 && (
          <nav {...railTarget("chapters")} aria-label="Chapters" className="scroll-mt-24 rounded-2xl bg-gradient-to-br from-[rgb(var(--tier-rgb)/.08)] to-white/[.03] p-2">
            <p className="flex items-center gap-2 px-2 py-1.5 text-xs font-semibold uppercase tracking-[.16em] text-white/60">
              <ListVideo size={14} className="text-[var(--tier)]" /> Chapters
            </p>
            <ol className="grid gap-0.5 sm:grid-cols-2">
              {chapters.map((chapter, index) => (
                <li key={`${chapter.t}-${index}`}>
                  <button
                    type="button"
                    onClick={() => seek(chapter.t)}
                    aria-current={index === current ? "true" : undefined}
                    className={`flex w-full items-baseline gap-3 rounded-xl px-2 py-1.5 text-left text-sm transition ${
                      index === current ? "bg-[rgb(var(--tier-rgb)/.2)] text-white" : "text-white/80 hover:bg-white/[.06]"
                    }`}
                  >
                    <span className="w-11 shrink-0 font-mono text-xs text-[var(--tier)]">{clock(chapter.t)}</span>
                    <span className="min-w-0">{chapter.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}

        <LectureComments code={code} now={now} getTime={getTime} seek={seek} onMarkers={setMarkers} />
      </div>

      <div {...railTarget("notes")} className="grid min-h-[420px] scroll-mt-24 lg:sticky lg:top-24 lg:h-[min(720px,calc(100dvh-120px))]">
        <VideoNotes userId={userId} videoId={youtubeId} saved={saved} getTime={getTime} seek={seek} premium />
      </div>
    </div>
  );
}
