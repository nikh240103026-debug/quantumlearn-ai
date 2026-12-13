import "server-only";

import { MASTERCLASS_CONTENT } from "@/data/masterclassContent";
import { QUIZ_PASS } from "@/lib/masterclass";
import { shuffledOptions } from "@/lib/seeded";

/*
 * The only reader of src/data/masterclassContent.ts, which holds the answers.
 * Questions leave the server without them; answers come back only after a
 * pass, so a failed attempt can't be used to copy the key.
 */

export type PublicQuestion = { id: string; question: string; options: { id: string; text: string }[] };
export type PublicLab = { task: string; template: string | null; question: string; options: { id: string; text: string }[] };

export function hasContent(code: string): boolean {
  return Object.hasOwn(MASTERCLASS_CONTENT, code);
}

function quizItems(code: string) {
  if (!hasContent(code)) return [];
  return MASTERCLASS_CONTENT[code].quiz.map(([question, options, answer, explanation], index) => {
    const id = `${code}-q${index + 1}`;
    return { id, question, explanation, ...shuffledOptions(id, options, answer) };
  });
}

export function getQuiz(code: string): PublicQuestion[] {
  return quizItems(code).map(({ id, question, options }) => ({ id, question, options }));
}

/** Right answers needed: 4 of 5, or the same share of a longer quiz. */
export function passMark(total: number): number {
  return Math.ceil((total * QUIZ_PASS) / 5);
}

export function gradeQuiz(code: string, answers: Record<string, unknown>) {
  const items = quizItems(code);
  const marks = items.map((item) => answers[item.id] === item.correct);
  const score = marks.filter(Boolean).length;
  const passed = items.length > 0 && score >= passMark(items.length);

  return {
    score,
    total: items.length,
    passed,
    needed: passMark(items.length),
    results: items.map((item, index) => ({
      id: item.id,
      right: marks[index],
      // Only after a pass: the key isn't handed out to guess against.
      ...(passed && { correct: item.correct, explanation: item.explanation }),
    })),
  };
}

function labItem(code: string) {
  if (!hasContent(code)) return null;
  const lab = MASTERCLASS_CONTENT[code].lab;
  return { ...lab, ...shuffledOptions(`${code}-lab`, lab.options, lab.answer) };
}

export function getLab(code: string): PublicLab | null {
  const lab = labItem(code);
  return lab ? { task: lab.task, template: lab.template ?? null, question: lab.question, options: lab.options } : null;
}

export function gradeLab(code: string, answer: unknown) {
  const lab = labItem(code);
  if (!lab) return null;
  const right = answer === lab.correct;
  return { right, ...(right && { explanation: lab.explanation }) };
}
