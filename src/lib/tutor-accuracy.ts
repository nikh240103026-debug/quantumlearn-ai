import "server-only";

import { LESSON_QUIZZES } from "@/data/lessonQuizzes";
import { getLessonQuiz } from "@/lib/lesson-quiz";
import { getQuestionsByAssessmentId } from "@/lib/assessment/questionService";

export type AccuracyQuestion = { id: string; question: string; options: { id: string; text: string }[]; correct: string };

/** Every question with a known answer, in a fixed order. */
export function accuracyQuestions(): AccuracyQuestion[] {
  return [
    ...Object.keys(LESSON_QUIZZES).flatMap((slug) => getLessonQuiz(slug)),
    ...["quantum-fundamentals-final", "quantum-algorithms-final"].flatMap((id) =>
      getQuestionsByAssessmentId(id).map((q) => ({ ...q, correct: q.correctAnswer })),
    ),
  ].map(({ id, question, options, correct }) => ({ id, question, options, correct }));
}

export function accuracyPrompt({ question, options }: AccuracyQuestion): string {
  return `${question}\n\n${options.map((o) => `${o.id}. ${o.text}`).join("\n")}\n\nExplain briefly, then finish with a last line in exactly this form:\nANSWER: <letter>`;
}

export function parseAnswer(reply: string): string | null {
  const matches = [...reply.matchAll(/ANSWER\s*[:：]\s*[*_(\s]*([A-D])\b/gi)];
  return matches.at(-1)?.[1].toUpperCase() ?? null;
}
