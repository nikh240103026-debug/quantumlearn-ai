/*
 * The Quantum Lab Masterclass: 150 video lectures in 3 levels and 14 modules.
 * The syllabus is generated from the course files (src/data/masterclassSyllabus.ts);
 * which lectures have a video is in the database (masterclass_videos).
 *
 * Videos are free to watch for anyone signed in. The Masterclass pass unlocks
 * the extras: graded quizzes, lab exercises, progress and level certificates.
 * Module 01 is a free sample, extras included.
 */
import { MASTERCLASS_MODULES } from "@/data/masterclassSyllabus";

export type MasterclassLevel = "beginner" | "intermediate" | "advanced";

export type MasterclassLecture = {
  code: string;
  title: string;
  goals: string;
  lab: string;
  /** A ★ lab session: practice for the whole module. */
  labSession: boolean;
};

export type MasterclassModule = {
  number: number;
  title: string;
  level: MasterclassLevel;
  lectures: readonly MasterclassLecture[];
};

export type Chapter = { t: number; title: string };

/** A published lecture video, as stored in masterclass_videos. */
export type MasterclassVideo = {
  code: string;
  youtubeId: string;
  durationSeconds: number | null;
  chapters: Chapter[];
};

export type LectureProgress = {
  code: string;
  watched: boolean;
  quizBest: number | null;
  quizTotal: number | null;
  quizPassed: boolean;
  labPassed: boolean;
};

export const LEVELS: readonly { id: MasterclassLevel; title: string; certificateId: string; blurb: string }[] = [
  { id: "beginner", title: "Beginner", certificateId: "masterclass-beginner", blurb: "The maths toolkit, one qubit, gates, entanglement and measurement." },
  { id: "intermediate", title: "Intermediate", certificateId: "masterclass-intermediate", blurb: "Protocols, oracle algorithms, Grover, QFT, phase estimation, Shor and compilation." },
  { id: "advanced", title: "Advanced", certificateId: "masterclass-advanced", blurb: "Noise, error correction, variational algorithms, real frameworks and capstones." },
];

/** Modules whose extras are free for everyone signed in. */
export const FREE_MODULES: readonly number[] = [1];

/** Quiz questions right, out of 5, to pass. */
export const QUIZ_PASS = 4;

export const MASTERCLASS_TITLE = "Quantum Lab Masterclass";

export const ALL_LECTURES: readonly (MasterclassLecture & { module: number; level: MasterclassLevel })[] =
  MASTERCLASS_MODULES.flatMap((m) => m.lectures.map((lecture) => ({ ...lecture, module: m.number, level: m.level })));

const CODE = /^L\d{3}$/;

export function isLectureCode(value: unknown): value is string {
  return typeof value === "string" && CODE.test(value);
}

export function findLecture(code: string) {
  const index = ALL_LECTURES.findIndex((lecture) => lecture.code === code);
  if (index < 0) return null;
  return {
    lecture: ALL_LECTURES[index],
    module: MASTERCLASS_MODULES.find((m) => m.number === ALL_LECTURES[index].module)!,
    previous: ALL_LECTURES[index - 1] ?? null,
    next: ALL_LECTURES[index + 1] ?? null,
  };
}

export function lecturesOfLevel(level: MasterclassLevel) {
  return ALL_LECTURES.filter((lecture) => lecture.level === level);
}

export function isFreeLecture(code: string): boolean {
  const lecture = ALL_LECTURES.find((item) => item.code === code);
  return Boolean(lecture && FREE_MODULES.includes(lecture.module));
}

/** A lecture is complete once its quiz and its lab exercise are passed. */
export function isComplete(progress: LectureProgress | undefined): boolean {
  return Boolean(progress?.quizPassed && progress.labPassed);
}

export function formatDuration(seconds: number | null): string {
  if (!seconds) return "";
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** "0:00 Intro" lines, as in a YouTube description. */
export function parseChapters(text: string): Chapter[] {
  const chapters: Chapter[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:(\d+):)?(\d{1,2}):(\d{2})\s+[-–—·]?\s*(.+?)\s*$/.exec(line);
    if (!match) continue;
    const t = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    chapters.push({ t, title: match[4].slice(0, 120) });
  }
  return chapters.sort((a, b) => a.t - b.t).slice(0, 60);
}

export function formatChapters(chapters: Chapter[]): string {
  return chapters.map((chapter) => `${clock(chapter.t)} ${chapter.title}`).join("\n");
}

export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours ? `${hours}:${two(minutes)}:${two(whole % 60)}` : `${minutes}:${two(whole % 60)}`;
}

/** Accepts a bare id or any YouTube link form. */
export function youtubeIdFrom(input: string): string | null {
  const text = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  try {
    const url = new URL(text);
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    if (host === "youtu.be") return pick(url.pathname.slice(1));
    if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "studio.youtube.com") {
      const v = url.searchParams.get("v");
      if (v) return pick(v);
      const match = /^\/(?:embed|shorts|live|video)\/([^/]+)/.exec(url.pathname);
      if (match) return pick(match[1]);
    }
  } catch {}
  return null;
}

const pick = (value: string) => (/^[A-Za-z0-9_-]{11}$/.test(value) ? value : null);
