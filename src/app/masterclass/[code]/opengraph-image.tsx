import { previewCard, previewSize, previewType } from "@/components/seo/PreviewCard";
import { ALL_LECTURES, findLecture, LEVELS, MASTERCLASS_TITLE } from "@/lib/masterclass";

// The link preview for a lecture: its title, module and level.
export const alt = `A lecture of the ${MASTERCLASS_TITLE}`;
export const size = previewSize;
export const contentType = previewType;

export function generateStaticParams() {
  return ALL_LECTURES.map(({ code }) => ({ code }));
}

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const found = findLecture((await params).code);
  if (!found) return previewCard({ kicker: MASTERCLASS_TITLE, title: "Quantum computing video course" });
  const { lecture, module } = found;
  return previewCard({
    kicker: `${MASTERCLASS_TITLE} · Lecture ${lecture.code}`,
    title: lecture.title,
    subtitle: `Module ${module.number}: ${module.title}`,
    tags: [LEVELS.find((level) => level.id === lecture.level)?.title ?? "Lecture", "Video", "Quiz", "Lab exercise"],
  });
}
