import "server-only";

import type { AssessmentQuestion } from "@/types/assessmentQuestion";

export interface AssessmentGrade {
  score: number;
  totalMarks: number;
  correctAnswers: number;
  wrongAnswers: number;
  skippedAnswers: number;
  accuracy: number;
  passed: boolean;
  /** { topic: [correct, total] } */
  topicResults: Record<string, [number, number]>;
}

export function gradeAssessment(
  questions: AssessmentQuestion[],
  answers: Record<string, string>,
  passingMarks: number = 50
): AssessmentGrade {
  let score = 0;
  let correctAnswers = 0;
  let wrongAnswers = 0;
  let skippedAnswers = 0;
  const topicResults: Record<string, [number, number]> = {};

  const totalMarks = questions.reduce(
    (sum, question) => sum + question.marks,
    0
  );

  questions.forEach((question) => {
    const answer = answers[question.id];
    const topic = (topicResults[question.topic] ??= [0, 0]);
    topic[1]++;

    if (!answer) {
      skippedAnswers++;
      return;
    }

    if (answer === question.correctAnswer) {
      correctAnswers++;
      topic[0]++;
      score += question.marks;
    } else {
      wrongAnswers++;
    }
  });

  const accuracy =
    questions.length === 0
      ? 0
      : Math.round((correctAnswers / questions.length) * 100);

  const percentage =
    totalMarks === 0
      ? 0
      : (score / totalMarks) * 100;

  return {
    score,
    totalMarks,
    correctAnswers,
    wrongAnswers,
    skippedAnswers,
    accuracy,
    passed: percentage >= passingMarks,
    topicResults,
  };
}