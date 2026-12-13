import { describe, expect, it } from "vitest";

import { getTerm, GLOSSARY } from "@/data/glossary";
import { EXPO_TOKEN } from "@/lib/push";
import { unsubscribePath, validUnsubscribe } from "@/lib/reminders";
import { assessments } from "@/data/assessments";
import { gradeAssessment } from "@/lib/assessment/gradingService";
import { getFinalTestForCourse } from "@/lib/assessment/assessmentService";
import { pickPaper } from "@/lib/assessment/draw";
import { getQuestionsByAssessmentId } from "@/lib/assessment/questionService";
import { LESSON_VIDEOS } from "@/data/lessonVideos";
import { formatTimestamp, readEntries } from "@/lib/video-notes";
import { buildSystemInstruction } from "@/lib/tutor-prompt";
import { LESSON_QUIZZES } from "@/data/lessonQuizzes";
import { splitMarkdown } from "@/lib/languages";
import { getLessonQuiz, gradeLessonQuiz } from "@/lib/lesson-quiz";
import { sortTopics } from "@/lib/progress-report";
import { accuracyQuestions, parseAnswer } from "@/lib/tutor-accuracy";
import { ageProblem } from "@/lib/age";
import { GRIEVANCES, GUIDELINES, PRIVACY, TERMS } from "@/data/legal";
import { nextReview } from "@/lib/flashcards";
import { redactText, safePath } from "@/lib/monitoring/redact";
import { needsOnboarding } from "@/lib/onboarding";

describe.each(assessments)("assessment $id", (assessment) => {
  const bank = getQuestionsByAssessmentId(assessment.id);
  const questions = pickPaper(assessment.id, "seed");

  it("matches its description", () => {
    expect(questions).toHaveLength(assessment.questions);
    expect(questions.reduce((sum, q) => sum + q.marks, 0)).toBe(assessment.totalMarks);
  });

  it("has valid, distinct options and a real answer", () => {
    expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length);
    expect(new Set(bank.map((q) => q.question)).size).toBe(bank.length);
    for (const q of bank) {
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
      expect(q.options.map((o) => o.id)).toContain(q.correctAnswer);
    }
  });

  it("passes a perfect paper and fails an empty one", () => {
    const answers = Object.fromEntries(questions.map((q) => [q.id, q.correctAnswer]));
    expect(gradeAssessment(questions, answers, assessment.passingMarks).passed).toBe(true);
    expect(gradeAssessment(questions, {}, assessment.passingMarks).passed).toBe(false);
  });
});

it("links the final test to its course only", () => {
  expect(getFinalTestForCourse("quantum-computing-fundamentals")?.id).toBe("quantum-fundamentals-final");
  expect(getFinalTestForCourse("another-course")).toBeUndefined();
});

it("is for adults only", () => {
  for (const age of [0, 17, 121, 18.5, NaN]) expect(ageProblem(age)).not.toBeNull();
  for (const age of [18, 120]) expect(ageProblem(age)).toBeNull();
});

it("has well-formed legal documents", () => {
  for (const doc of [PRIVACY, TERMS, GUIDELINES, GRIEVANCES]) {
    expect(new Set(doc.sections.map((s) => s.id)).size).toBe(doc.sections.length);
    expect(JSON.stringify(doc)).not.toMatch(/undefined|any age|under 13/i);
  }
});

it("spaces flashcards out when remembered and brings them back when forgotten", () => {
  expect(nextReview(0, "good", 0).interval_days).toBe(1);
  expect(nextReview(4, "good", 0).interval_days).toBe(8);
  expect(nextReview(300, "easy", 0).interval_days).toBe(365);
  expect(nextReview(50, "again", 0)).toEqual({ interval_days: 0, due_at: new Date(600_000).toISOString() });
});

describe("error reports", () => {
  it("never keep tokens or emails", () => {
    expect(safePath("/reset-password?token_hash=abc#x")).toBe("/reset-password");
    expect(safePath("/verify/secret-token")).toBe("/verify/[token]");
    const text = redactText("a@b.com https://x.com/y?t=1 eyJabc.def.ghi sb_secret_123");
    expect(text).not.toMatch(/a@b\.com|t=1|eyJ|secret_123/);
  });
});

it("sends only new accounts to onboarding", () => {
  const user = (created: Date, done?: boolean) =>
    ({ created_at: created.toISOString(), user_metadata: { onboarding_done: done } }) as never;
  expect(needsOnboarding(user(new Date()))).toBe(true);
  expect(needsOnboarding(user(new Date(), true))).toBe(false);
  expect(needsOnboarding(user(new Date(0)))).toBe(false);
});

describe("random papers", () => {
  const ids = (seed: string) => pickPaper("quantum-fundamentals-final", seed).map((q) => q.id);

  it("stay the same for one seed and differ between seeds", () => {
    expect(ids("a")).toEqual(ids("a"));
    expect(ids("a")).not.toEqual(ids("b"));
  });

  it("cover every topic equally", () => {
    const counts = new Map<string, number>();
    for (const q of pickPaper("quantum-fundamentals-final", "a")) counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1);
    expect([...counts.values()]).toEqual(Array(10).fill(2));
  });
});

describe("lesson quizzes", () => {
  it.each(Object.keys(LESSON_QUIZZES))("%s is valid", (slug) => {
    const quiz = getLessonQuiz(slug);
    expect(quiz).toHaveLength(3);
    for (const [index, item] of quiz.entries()) {
      const [, options, answer] = LESSON_QUIZZES[slug][index];
      expect(new Set(options).size).toBe(4);
      // Shuffling must keep the right answer right.
      expect(item.options.find((o) => o.id === item.correct)?.text).toBe(options[answer]);
    }
    const perfect = Object.fromEntries(quiz.map((item) => [item.id, item.correct]));
    expect(gradeLessonQuiz(slug, perfect).score).toBe(3);
    expect(gradeLessonQuiz(slug, {}).score).toBe(0);
  });

  it("ignores unknown lessons", () => {
    expect(getLessonQuiz("nope")).toEqual([]);
    expect(getLessonQuiz("constructor")).toEqual([]);
  });

  it("spreads the right answers over the letters", () => {
    const letters = new Set(accuracyQuestions().map((q) => q.correct));
    expect([...letters].sort()).toEqual(["A", "B", "C", "D"]);
  });
});

it("sorts topics and skips those with too few answers", () => {
  const row = (title: string, correct: number, total: number) => ({ key: title, title, correct, total, href: "/", source: "s" });
  const report = sortTopics([row("bad", 1, 5), row("ok", 7, 10), row("good", 9, 10), row("few", 0, 2)]);
  expect([report.weak, report.improving, report.strong].map((list) => list.map((r) => r.title))).toEqual([["bad"], ["ok"], ["good"]]);
});

it("splits lessons for translation without losing text or breaking blocks", () => {
  const block = "```python\n# not a heading\n" + "x = 1\n\n".repeat(600) + "```";
  const text = "# Title\n\n" + "word ".repeat(700) + "\n\n## Two\n\n" + block + "\n\n$$\na\n\nb\n$$\n\n## Three\nend";
  const parts = splitMarkdown(text);
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.join("\n")).toBe(text);
  for (const part of parts) {
    expect((part.match(/```/g) ?? []).length % 2).toBe(0);
    expect((part.match(/\$\$/g) ?? []).length % 2).toBe(0);
  }
});

it("reads the tutor's final answer", () => {
  expect(parseAnswer("B looks right.\nANSWER: C")).toBe("C");
  expect(parseAnswer("ANSWER: A\nNo, wait.\n**ANSWER: (d)**")).toBe("D");
  expect(parseAnswer("I am not sure")).toBeNull();
});

it("has a consistent glossary", () => {
  expect(new Set(GLOSSARY.map((term) => term.slug)).size).toBe(GLOSSARY.length);
  for (const term of GLOSSARY) {
    expect(term.slug).toMatch(/^[a-z0-9-]+$/);
    for (const slug of term.related) expect([term.slug, slug, Boolean(getTerm(slug))]).toEqual([term.slug, slug, true]);
    expect(term.related).not.toContain(term.slug);
  }
});

it("only accepts its own unsubscribe links", () => {
  const query = new URL(unsubscribePath("user-1"), "https://x.test").searchParams;
  expect(validUnsubscribe("user-1", query.get("s")!)).toBe(true);
  expect(validUnsubscribe("user-2", query.get("s")!)).toBe(false);
  expect(validUnsubscribe("user-1", "")).toBe(false);
});

it("accepts Expo push tokens only", () => {
  expect(EXPO_TOKEN.test("ExponentPushToken[abcDEF123_-xyz]")).toBe(true);
  expect(EXPO_TOKEN.test("https://evil.example")).toBe(false);
});

it("has valid videos, each used once, for every lesson listed", () => {
  const ids = Object.values(LESSON_VIDEOS).flat().map((video) => video.id);
  expect(Object.keys(LESSON_VIDEOS).length).toBeGreaterThanOrEqual(10);
  for (const [slug, videos] of Object.entries(LESSON_VIDEOS)) {
    expect([slug, /^[a-z0-9-]+$/.test(slug) && videos.length > 0]).toEqual([slug, true]);
  }
  expect(ids.every((id) => /^[A-Za-z0-9_-]{11}$/.test(id))).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
});

it("formats video times and ignores broken stored notes", () => {
  expect([formatTimestamp(0), formatTimestamp(83.9), formatTimestamp(3723)]).toEqual(["0:00", "1:23", "1:02:03"]);
  expect(readEntries([{ t: 5, text: "a" }, { t: "x", text: "b" }, { text: " " }, null, 3])).toEqual([{ t: 5, text: "a" }, { t: null, text: "b" }]);
  expect(readEntries("no")).toEqual([]);
});

it("tells the tutor about the platform and the learner's real progress", () => {
  const prompt = buildSystemInstruction(null, {}, "Next lesson: Entanglement (/learn/entanglement).");
  expect(prompt).toContain("Nikhil Raj");
  expect(prompt).toContain("/quantum-lab");
  expect(prompt).toContain("Next lesson: Entanglement");
  expect(buildSystemInstruction(null, {})).not.toContain("learner's progress (trusted");
});
