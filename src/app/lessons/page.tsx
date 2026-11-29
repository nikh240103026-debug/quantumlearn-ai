import type { Metadata } from "next";
import Link from "next/link";

import { card, Empty, PlainPage } from "@/components/ui/Plain";
import { getPublicCourses } from "@/lib/public-lessons";

// Not built in advance: a paused database must not fail a deploy.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Free quantum computing lessons",
  description: "Preview every published lesson: qubits, superposition, measurement, gates, entanglement and circuits.",
  alternates: { canonical: "/lessons" },
};

export default async function PublicLessonsPage() {
  const courses = (await getPublicCourses()).filter((course) => course.lessons.length);

  return (
    <PlainPage title="Quantum computing lessons" intro="Read the start of any lesson. A free account opens the rest, with quizzes, notes and an AI tutor.">
      {courses.length === 0 && <Empty>No lessons are published yet.</Empty>}
      {courses.map((course) => (
        <section key={course.id} className={card}>
          <h2 className="text-xl font-semibold">{course.title}</h2>
          {course.description && <p className="mt-2 text-sm leading-6 text-white/70">{course.description}</p>}
          <ol className="mt-5 space-y-2">
            {course.lessons.map((lesson) => (
              <li key={lesson.slug}>
                <Link href={`/lessons/${encodeURIComponent(lesson.slug)}`} className="block rounded-xl bg-white/[.04] px-4 py-3 transition hover:bg-white/[.09]">
                  <span className="block text-sm font-semibold">{lesson.title}</span>
                  {lesson.description && <span className="mt-1 block text-sm leading-6 text-white/70">{lesson.description}</span>}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </PlainPage>
  );
}
