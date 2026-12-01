import Link from "next/link";

export type LessonEditorial = {
  author: string | null;
  reviewer: string | null;
  reviewer_title: string | null;
  reviewed_on: string | null;
  sources: string | null;
  youtube_id: string | null;
};

export function LessonSources({ editorial }: { editorial: LessonEditorial }) {
  const sources = (editorial.sources ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
  const people = [
    editorial.author && `Written by ${editorial.author}`,
    editorial.reviewer &&
      `Reviewed by ${editorial.reviewer}${editorial.reviewer_title ? `, ${editorial.reviewer_title}` : ""}`,
    editorial.reviewed_on && `Last reviewed ${editorial.reviewed_on}`,
  ].filter(Boolean);

  if (!people.length && !sources.length) return null;

  return (
    <section className="mt-8 max-w-5xl rounded-2xl bg-white p-6 text-sm leading-6 text-[#111318]/75 sm:p-8">
      <h2 className="text-lg font-bold text-[#111318]">About this lesson</h2>
      {people.length > 0 && <p className="mt-2">{people.join(" · ")}</p>}
      {sources.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5">
          {sources.map((source, index) => (
            <li key={index} className="break-words">
              {/^https?:\/\/\S+$/.test(source) ? (
                <a href={source} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:text-blue-900">{source}</a>
              ) : (
                source
              )}
            </li>
          ))}
        </ul>
      )}
      <Link href="/corrections" className="mt-3 inline-block font-semibold text-blue-700 hover:text-blue-900">Corrections</Link>
    </section>
  );
}
