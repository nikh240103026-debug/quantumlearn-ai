import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { signInPath } from "@/lib/return-to";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "My notes", robots: { index: false } };

export default async function NotesPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect(signInPath("/notes"));

  const notes = await supabase
    .from("lesson_notes")
    .select("lesson_id, body, updated_at")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  const lessons = notes.data?.length
    ? await supabase
        .from("lessons")
        .select("id, title, slug")
        .eq("is_published", true)
        .in("id", notes.data.map((note) => note.lesson_id))
    : null;

  const error = notes.error ?? lessons?.error;
  if (error) console.error("[NOTES]", error);

  const lessonById = new Map((lessons?.data ?? []).map((lesson) => [lesson.id, lesson]));

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-28 sm:px-6">
        <h1 className="text-4xl font-semibold tracking-[-0.04em]">My notes</h1>
        <p className="mt-3 text-sm text-white/55">Only you can see these.</p>

        {error ? (
          <p role="alert" className="mt-10 rounded-2xl bg-red-400/10 p-6 text-sm text-red-200">
            Your notes couldn&apos;t be loaded. Please try again later.
          </p>
        ) : !notes.data?.length ? (
          <p className="mt-10 rounded-2xl bg-white/[.04] p-10 text-center text-sm text-white/55">
            No notes yet. Open a lesson and write one under the text.
          </p>
        ) : (
          <ul className="mt-10 space-y-4">
            {notes.data.map((note) => {
              const lesson = lessonById.get(note.lesson_id);

              return (
                <li key={note.lesson_id} className="rounded-2xl bg-white/[.04] p-6">
                  <h2 className="text-lg font-semibold">
                    {lesson ? (
                      <Link href={`/learn/${encodeURIComponent(lesson.slug)}`} className="transition hover:text-blue-300">
                        {lesson.title}
                      </Link>
                    ) : (
                      "Lesson no longer available"
                    )}
                  </h2>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-white/70">{note.body}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
