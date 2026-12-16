import type { Metadata } from "next";
import { redirect } from "next/navigation";

import PersistentAITutor from "@/components/ai/PersistentAITutor";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { signInPath } from "@/lib/return-to";
import { lessonSlugFromSource } from "@/lib/tutor-context";

export const metadata: Metadata = { title: "AI Tutor", robots: { index: false } };

type SearchParams = {
  topic?: string | string[];
  source?: string | string[];
  reason?: string | string[];
  chapter?: string | string[];
  lessonId?: string | string[];
  lessonSlug?: string | string[];
};

type AITutorPageProps = {
  searchParams: Promise<SearchParams>;
};

function getParam(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export default async function AITutorPage({
  searchParams,
}: AITutorPageProps) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(signInPath("/ai-tutor"));

  const params = await searchParams;

  const topic = getParam(params.topic);
  const source = getParam(params.source);
  const reason = getParam(params.reason);
  const chapter = getParam(params.chapter);
  const lessonId = getParam(params.lessonId);
  // Opened from a lesson page: that lesson is what the learner is asking about.
  const lessonSlug = getParam(params.lessonSlug) ?? lessonSlugFromSource(source) ?? undefined;

  // Its title, for the "Asking about" chip. Read with the learner's own
  // client, so a lesson they can't open is never named.
  let lessonTitle: string | undefined;
  if (lessonSlug) {
    const { data: lesson } = await supabase
      .from("lessons")
      .select("title")
      .eq("slug", lessonSlug)
      .eq("is_published", true)
      .maybeSingle();
    if (typeof lesson?.title === "string") lessonTitle = lesson.title;
  }

  return (
    <main className="min-h-screen bg-[#05070d]">
      <PersistentAITutor
        initialTopic={topic}
        lessonTitle={lessonTitle}
        initialContext={{
          source: source ?? "ai-tutor",
          reason,
          chapter,
          lessonId,
          lessonSlug: lessonTitle ? lessonSlug : undefined,
        }}
      />
    </main>
  );
}