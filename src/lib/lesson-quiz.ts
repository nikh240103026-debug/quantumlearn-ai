import "server-only";

import { LESSON_QUIZZES } from "@/data/lessonQuizzes";
import { shuffledOptions } from "@/lib/seeded";

export function getLessonQuiz(slug: string) {
  if (!Object.hasOwn(LESSON_QUIZZES, slug)) return [];

  return LESSON_QUIZZES[slug].map(([question, options, answer, explanation], index) => {
    const id = `${slug}-${index + 1}`;
    return { id, question, explanation, ...shuffledOptions(id, options, answer) };
  });
}

export function gradeLessonQuiz(slug: string, answers: Record<string, unknown>) {
  const results = getLessonQuiz(slug).map((item) => ({
    id: item.id,
    question: item.question,
    correct: item.correct,
    correctText: item.options.find((option) => option.id === item.correct)?.text ?? "",
    explanation: item.explanation,
    right: answers[item.id] === item.correct,
  }));

  return { results, score: results.filter((item) => item.right).length, total: results.length };
}
