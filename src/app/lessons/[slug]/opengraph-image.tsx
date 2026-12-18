import { previewCard, previewSize, previewType } from "@/components/seo/PreviewCard";
import { getLessonPreview } from "@/lib/public-lessons";

// The link preview for a lesson: its title and how long it takes.
export const alt = "A free quantum computing lesson";
export const size = previewSize;
export const contentType = previewType;
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  let lesson: Awaited<ReturnType<typeof getLessonPreview>> = null;
  try {
    lesson = await getLessonPreview(slug);
  } catch (error) {
    // The database is down: a plain card is better than a broken image.
    console.error("[LESSON IMAGE]", error);
  }
  return previewCard({
    kicker: "Free quantum computing lesson",
    title: lesson?.title ?? "Learn quantum computing",
    tags: [...(lesson?.duration_minutes ? [`${lesson.duration_minutes} min read`] : []), "Lesson", "Quiz", "Quantum Lab"],
  });
}
