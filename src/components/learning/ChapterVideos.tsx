import { Play, PlayCircle } from "lucide-react";

import { LESSON_VIDEOS } from "@/data/lessonVideos";

const FILLS = [
  "from-blue-600 to-indigo-800",
  "from-indigo-600 to-violet-800",
  "from-violet-600 to-blue-800",
  "from-cyan-700 to-blue-800",
  "from-blue-700 to-cyan-900",
];

/** One tile per chapter. Each opens that chapter's playlist in a new tab. */
export function ChapterVideos({ lessons }: { lessons: { id: string; slug: string; title: string; order_index: number }[] }) {
  const chapters = lessons.filter((lesson) => LESSON_VIDEOS[lesson.slug]);
  if (!chapters.length) return null;

  return (
    <section id="videos" className="scroll-mt-24 bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
          <PlayCircle size={14} /> Video lectures
        </p>
        <h2 className="mt-2 text-2xl font-bold text-white">Watch each chapter</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {chapters.map((lesson, index) => (
            <li key={lesson.id}>
              <a
                href={`/videos/${encodeURIComponent(lesson.slug)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`group relative flex h-full min-h-44 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-900/40 ${FILLS[index % FILLS.length]}`}
              >
                <span aria-hidden="true" className="absolute -right-2 -top-5 text-[96px] font-black leading-none text-white/10">{lesson.order_index}</span>
                <span className="relative">
                  <span className="block text-xs font-semibold text-white/85">Chapter {lesson.order_index}</span>
                  <span className="mt-2 block text-lg font-bold leading-6">{lesson.title}</span>
                </span>
                <span className="relative mt-6 flex items-center justify-between text-sm text-white/90">
                  {LESSON_VIDEOS[lesson.slug].length} videos
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-white/20 transition group-hover:bg-white group-hover:text-blue-700">
                    <Play size={16} fill="currentColor" />
                  </span>
                </span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
