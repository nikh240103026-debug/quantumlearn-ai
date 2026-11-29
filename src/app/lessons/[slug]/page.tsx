import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";

import { JsonLd } from "@/components/seo/JsonLd";
import { getLessonPreview } from "@/lib/public-lessons";
import { site } from "@/lib/site";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

// Rendered on first visit, then cached.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lesson = await getLessonPreview((await params).slug);
  if (!lesson) return { title: "Lesson not found", robots: { index: false } };

  const description = lesson.description ?? `Learn about ${lesson.title}.`;
  const path = `/lessons/${lesson.slug}`;
  return {
    title: lesson.title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "article", title: lesson.title, description, url: path },
  };
}

export default async function LessonPreviewPage({ params }: Props) {
  const lesson = await getLessonPreview((await params).slug);
  if (!lesson) notFound();

  return (
    <main className="min-h-screen bg-[#f5f5f3] text-[#111318]">
      <JsonLd
        data={{
          "@type": "LearningResource",
          name: lesson.title,
          description: lesson.description ?? undefined,
          url: `${site.url}/lessons/${lesson.slug}`,
          inLanguage: "en",
          isAccessibleForFree: true,
          learningResourceType: "Lesson",
          ...(lesson.duration_minutes && { timeRequired: `PT${lesson.duration_minutes}M` }),
          ...(lesson.updated_at && { dateModified: lesson.updated_at }),
          provider: { "@type": "Organization", name: site.name, url: site.url },
        }}
      />
      <article className="mx-auto max-w-3xl px-5 pb-24 pt-28 sm:px-8">
        <Link href="/lessons" className="text-sm font-semibold text-blue-700 hover:text-blue-900">All lessons</Link>
        <h1 className="mt-5 text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">{lesson.title}</h1>
        {lesson.description && <p className="mt-4 text-lg leading-8 text-[#111318]/75">{lesson.description}</p>}

        <div className="lesson-content mt-10 max-w-none space-y-4 overflow-x-auto text-[17px] leading-8 text-[#111318]/85 [&_a]:text-blue-700 [&_a]:underline [&_h2]:pt-4 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-bold [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-[#090c11] [&_pre]:p-4 [&_pre]:text-slate-100 [&_ul]:list-disc">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex]}
            // The page already has its one h1.
            components={{ h1: ({ children }) => <h2>{children}</h2> }}
          >
            {lesson.content}
          </ReactMarkdown>
        </div>

        <aside className="mt-12 rounded-2xl bg-[#05070d] p-7 text-white">
          <h2 className="text-xl font-semibold">{lesson.complete ? "Practise this lesson" : "Keep reading for free"}</h2>
          <p className="mt-2 text-sm leading-6 text-white/75">
            {lesson.complete ? "" : "This is the start of the lesson. "}Create an account for the full lesson, a quiz, flashcards, notes and the AI tutor.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold transition hover:bg-blue-500">Create a free account</Link>
            <Link href={`/learn/${encodeURIComponent(lesson.slug)}`} className="rounded-lg bg-white/10 px-5 py-3 text-sm transition hover:bg-white/20">I have an account</Link>
          </div>
        </aside>
      </article>
    </main>
  );
}
