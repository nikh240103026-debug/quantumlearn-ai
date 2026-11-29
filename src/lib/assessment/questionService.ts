// Contains correct answers: must never be bundled into client code.
import "server-only";

import { assessmentQuestions as bank } from "@/data/assessmentQuestion";
import { ALGORITHMS_FINAL, FUNDAMENTALS_EXTRA, type TopicItem } from "@/data/finalTestExtra";
import { finalTestQuestions } from "@/data/finalTestQuestions";
import { shuffledOptions } from "@/lib/seeded";
import { AssessmentQuestion } from "@/types/assessmentQuestion";

function fromTopicItems(assessmentId: string, prefix: string, items: readonly TopicItem[]): AssessmentQuestion[] {
  return items.map(([topic, question, options, answer, explanation], index) => {
    const id = `${prefix}-${index + 1}`;
    const shuffled = shuffledOptions(id, options, answer);
    return {
      id,
      assessmentId,
      question,
      options: shuffled.options,
      correctAnswer: shuffled.correct,
      explanation,
      marks: 5,
      difficulty: "Medium",
      topic,
    };
  });
}

const assessmentQuestions: AssessmentQuestion[] = [
  ...bank,
  ...finalTestQuestions,
  ...fromTopicItems("quantum-fundamentals-final", "qx", FUNDAMENTALS_EXTRA),
  ...fromTopicItems("quantum-algorithms-final", "qalg", ALGORITHMS_FINAL),
];

export function getQuestionsByAssessmentId(
  assessmentId: string
): AssessmentQuestion[] {
  return assessmentQuestions.filter(
    (question) => question.assessmentId === assessmentId
  );
}

export function getQuestionById(
  questionId: string
): AssessmentQuestion | undefined {
  return assessmentQuestions.find(
    (question) => question.id === questionId
  );
}

export function getQuestionCount(
  assessmentId: string
): number {
  return assessmentQuestions.filter(
    (question) => question.assessmentId === assessmentId
  ).length;
}

export function getTotalMarks(
  assessmentId: string
): number {
  return assessmentQuestions
    .filter(
      (question) => question.assessmentId === assessmentId
    )
    .reduce(
      (total, question) => total + question.marks,
      0
    );
}

export function getQuestionsByTopic(
  assessmentId: string,
  topic: string
): AssessmentQuestion[] {
  return assessmentQuestions.filter(
    (question) =>
      question.assessmentId === assessmentId &&
      question.topic === topic
  );
}

export function getQuestionsByDifficulty(
  assessmentId: string,
  difficulty: "Easy" | "Medium" | "Hard"
): AssessmentQuestion[] {
  return assessmentQuestions.filter(
    (question) =>
      question.assessmentId === assessmentId &&
      question.difficulty === difficulty
  );
}