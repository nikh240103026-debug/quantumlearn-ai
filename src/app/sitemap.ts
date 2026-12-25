import type { MetadataRoute } from "next";

import { GLOSSARY } from "@/data/glossary";
import { HELP_GUIDES, HELP_UPDATED } from "@/data/help";
import { CIRCUITS, circuitPath } from "@/lib/circuit-library";
import { ALL_LECTURES } from "@/lib/masterclass";
import { getVideos } from "@/lib/masterclass-server";
import { getPublicCourses } from "@/lib/public-lessons";
import { site } from "@/lib/site";

// Not built in advance: a paused database must not fail a deploy.
export const dynamic = "force-dynamic";

// Pages that work without signing in. Full lessons need an account, so the
// public previews under /lessons are listed instead.
const PUBLIC_PATHS = [
  "",
  "/about",
  "/quantum-lab",
  "/quantum-lab/circuits",
  "/quantum-computer",
  "/masterclass",
  "/coding",
  "/coding/tutorials",
  "/coding/challenges",
  "/practice",
  "/resources",
  "/signup",
  "/login",
  "/help",
  "/contact",
  "/verify",
  "/privacy",
  "/terms",
  "/guidelines",
  "/grievance",
  "/security",
  "/accessibility",
  "/pricing",
  "/teachers",
  "/corrections",
  "/status",
  "/lessons",
  "/glossary",
  "/delete-account",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let lessons: MetadataRoute.Sitemap = [];
  try {
    lessons = (await getPublicCourses())
      .flatMap((course) => course.lessons)
      .map((lesson) => ({
        url: `${site.url}/lessons/${encodeURIComponent(lesson.slug)}`,
        ...(lesson.updated_at && { lastModified: lesson.updated_at }),
      }));
  } catch (error) {
    // The database is down: the other pages can still be listed.
    console.error("[SITEMAP]", error);
  }

  // Every recorded Masterclass lecture has a public page; ones still being recorded aren't listed yet.
  let lectures: MetadataRoute.Sitemap = [];
  try {
    const videos = await getVideos();
    lectures = ALL_LECTURES.filter((lecture) => videos.has(lecture.code)).map((lecture) => ({ url: `${site.url}/masterclass/${lecture.code}` }));
  } catch (error) {
    console.error("[SITEMAP] lectures", error);
  }

  return [
    ...[...PUBLIC_PATHS, ...GLOSSARY.map((term) => `/glossary/${term.slug}`), ...CIRCUITS.map((template) => circuitPath(template.id))].map((path) => ({
      url: `${site.url}${path}`,
    })),
    ...HELP_GUIDES.map((guide) => ({ url: `${site.url}/help/${guide.slug}`, lastModified: HELP_UPDATED })),
    ...lessons,
    ...lectures,
  ];
}
