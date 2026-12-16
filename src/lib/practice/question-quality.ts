/*
 * Checks that a multiple-choice question can be marked fairly: one stem
 * about a specific idea, four different options, exactly one of them true.
 *
 * A program cannot know physics, so "more than one true option" is found
 * by evidence inside the bank itself: a distractor that is the CORRECT
 * answer of another question is a true statement, and a question that
 * offers it as a wrong answer cannot be marked fairly.
 *
 * Used by the admin question editor (to refuse flawed questions) and by
 * scripts/audit-practice-questions.mjs. Plain TypeScript with no imports,
 * so Node can run it directly.
 */

export type BankQuestion = {
  id: string;
  question: string;
  options: string[];
  /** Index of the right option. Missing in exports made with the public key. */
  correctAnswer?: number | null;
  explanation?: string | null;
  difficulty?: string | null;
  topic?: string | null;
  chapterNumber?: number | null;
  status?: string | null;
};

/**
 * Stems written by the old generator. They name a topic but ask nothing
 * about it ("which statement is the most accurate conclusion?"), so any
 * true statement is a defensible answer.
 */
export const TEMPLATE_STEMS: ReadonlyArray<{ name: string; pattern: RegExp }> = [
  {
    name: "learner-applying",
    pattern: /\ba learner is applying the idea of\b[\s\S]*\bwhich statement is the most accurate conclusion\b/i,
  },
  {
    name: "engineer-reasoning",
    pattern: /\ban engineer is reasoning about a system where\b[\s\S]*\bwhich statement should be used as the technically correct basis\b/i,
  },
  {
    // The whole stem is a bare "which is true?" with no subject at all.
    name: "no-subject",
    pattern: /^\s*which (?:one )?(?:of the following |of these )?(?:statements? )?is (?:true|correct|accurate|the most accurate(?: conclusion)?)\s*\??\s*$/i,
  },
];

/** The name of the template a stem was built from, or null. */
export function templateStem(question: string): string | null {
  return TEMPLATE_STEMS.find((template) => template.pattern.test(question))?.name ?? null;
}

/** Options compared without case, spacing or a final full stop. */
export function normalizeOption(option: string): string {
  return option
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.。]\s*$/, "")
    .trim();
}

/** Problems that can be seen in the question alone. Empty when it is well formed. */
export function structuralProblems(question: BankQuestion, { needAnswer = true } = {}): string[] {
  const problems: string[] = [];
  const options = Array.isArray(question.options) ? question.options : [];

  if (!question.question?.trim()) problems.push("The question text is empty.");
  if (options.length !== 4) problems.push(`It has ${options.length} options; a question needs exactly 4.`);
  if (options.some((option) => typeof option !== "string" || !option.trim())) problems.push("An option is empty.");

  const seen = new Set<string>();
  for (const option of options) {
    if (typeof option !== "string") continue;
    const key = normalizeOption(option);
    if (seen.has(key)) problems.push(`The option "${option}" appears twice.`);
    seen.add(key);
  }

  if (needAnswer) {
    const answer = question.correctAnswer;
    if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= options.length) {
      problems.push("The correct option is missing or out of range.");
    }
    if (!question.explanation?.trim()) problems.push("It has no explanation.");
  }

  return problems;
}

/** For each true statement in the bank: the questions it is the right answer to. */
export function correctStatements(bank: readonly BankQuestion[]): Map<string, string[]> {
  const statements = new Map<string, string[]>();
  for (const question of bank) {
    const answer = question.correctAnswer;
    if (typeof answer !== "number") continue;
    const option = question.options?.[answer];
    if (typeof option !== "string") continue;
    const key = normalizeOption(option);
    statements.set(key, [...(statements.get(key) ?? []), question.id]);
  }
  return statements;
}

/**
 * Distractors of `question` that are the correct answer somewhere else in
 * the bank: true statements offered as wrong answers.
 */
export function trueDistractors(question: BankQuestion, statements: Map<string, string[]>): string[] {
  const answer = question.correctAnswer;
  if (typeof answer !== "number") return [];

  return (question.options ?? []).filter((option, index) => {
    if (index === answer || typeof option !== "string") return false;
    const others = (statements.get(normalizeOption(option)) ?? []).filter((id) => id !== question.id);
    return others.length > 0;
  });
}

export type QuestionFinding = {
  id: string;
  template: string | null;
  problems: string[];
  /** Distractors known to be true (correct answers elsewhere). */
  trueDistractors: string[];
  /** Other questions with the same four options: the same question reworded. */
  sameOptionsAs: string[];
  /** Options this question shares with 3 or more others (a shared pool). Weak signal. */
  pooledOptions: number;
  /** True when a learner could be marked wrong for a right answer. */
  unfair: boolean;
};

/** Checks every question against itself and the rest of the bank. */
export function auditBank(bank: readonly BankQuestion[]): QuestionFinding[] {
  const hasAnswers = bank.some((question) => typeof question.correctAnswer === "number");
  const statements = correctStatements(bank);

  const byOptionSet = new Map<string, string[]>();
  const optionUse = new Map<string, Set<string>>();

  for (const question of bank) {
    const keys = (question.options ?? []).filter((option) => typeof option === "string").map(normalizeOption);
    const setKey = [...keys].sort().join(" | ");
    byOptionSet.set(setKey, [...(byOptionSet.get(setKey) ?? []), question.id]);
    for (const key of keys) {
      if (!optionUse.has(key)) optionUse.set(key, new Set());
      optionUse.get(key)!.add(question.id);
    }
  }

  return bank.map((question) => {
    const keys = (question.options ?? []).filter((option) => typeof option === "string").map(normalizeOption);
    const template = templateStem(question.question ?? "");
    const problems = structuralProblems(question, { needAnswer: hasAnswers });
    const truths = trueDistractors(question, statements);
    const sameOptionsAs = (byOptionSet.get([...keys].sort().join(" | ")) ?? []).filter((id) => id !== question.id);
    const pooledOptions = keys.filter((key) => (optionUse.get(key)?.size ?? 0) >= 4).length;

    return {
      id: question.id,
      template,
      problems,
      trueDistractors: truths,
      sameOptionsAs,
      pooledOptions,
      // Certain: a true statement is offered as a wrong answer. Likely: a
      // template stem (it asks about nothing in particular) whose options
      // come from a pool shared with other questions.
      unfair: truths.length > 0 || (template !== null && pooledOptions >= 2),
    };
  });
}

/**
 * Why a single question must not be published, in words for the admin.
 * Null when it is fine. `bank` is the published questions (with answers).
 */
export function publishProblem(question: BankQuestion, bank: readonly BankQuestion[]): string | null {
  const problems = structuralProblems(question);
  if (problems.length) return problems[0];

  if (templateStem(question.question)) {
    return "This question uses a general template (it asks for “the most accurate statement” without asking about one idea). Rewrite it to ask about one specific thing.";
  }

  const truths = trueDistractors(question, correctStatements(bank));
  if (truths.length) {
    return `The wrong option "${truths[0]}" is the correct answer of another question, so it is true. Every wrong option must be false.`;
  }

  return null;
}
