/*
 * Server-side grading for the coding challenges. The answer patterns stay
 * out of the browser: only /api/coding/challenges/submit imports this.
 */

import type { EngineOutcome } from "@/lib/coding-engine";

export type ChallengeDifficulty = "Beginner" | "Intermediate" | "Advanced";

export type ChallengeDefinition = {
  id: string;
  points: number;
  difficulty: ChallengeDifficulty;
  topic: string;
  expected: string;
  requiredPatterns: RegExp[];
};

export const CHALLENGES: ChallengeDefinition[] = [
  {
    id: "create-qubit",
    points: 10,
    difficulty: "Beginner",
    topic: "Quantum Circuit",
    expected: "Circuit created with exactly 1 qubit.",
    requiredPatterns: [/QuantumCircuit\s*\(\s*1\s*\)/i],
  },
  {
    id: "apply-x",
    points: 15,
    difficulty: "Beginner",
    topic: "Quantum Gates",
    expected: "Pauli-X gate applied to qubit 0.",
    requiredPatterns: [/QuantumCircuit\s*\(\s*1\s*\)/i, /\.x\s*\(\s*0\s*\)/i],
  },
  {
    id: "superposition",
    points: 20,
    difficulty: "Beginner",
    topic: "Superposition",
    expected: "Hadamard gate applied to qubit 0.",
    requiredPatterns: [/QuantumCircuit\s*\(\s*1\s*\)/i, /\.h\s*\(\s*0\s*\)/i],
  },
  {
    id: "bell-state",
    points: 30,
    difficulty: "Intermediate",
    topic: "Entanglement",
    expected: "Bell-state circuit created using H and CNOT.",
    requiredPatterns: [/QuantumCircuit\s*\(\s*2\s*\)/i, /\.h\s*\(\s*0\s*\)/i, /\.cx\s*\(\s*0\s*,\s*1\s*\)/i],
  },
  {
    id: "measurement",
    points: 35,
    difficulty: "Intermediate",
    topic: "Measurement",
    expected: "Qubit measured into classical bit 0.",
    requiredPatterns: [
      /QuantumCircuit\s*\(\s*1\s*,\s*1\s*\)/i,
      /\.h\s*\(\s*0\s*\)/i,
      /\.measure\s*\(\s*0\s*,\s*0\s*\)/i,
    ],
  },
];

export function findChallenge(id: unknown): ChallengeDefinition | null {
  return typeof id === "string" ? (CHALLENGES.find((item) => item.id === id) ?? null) : null;
}

/*
 * Remove Python comments and string literals so required operations
 * can't be "satisfied" by text in a comment or a string.
 */
export function stripCommentsAndStrings(code: string): string {
  return code
    .replace(/("""|''')[\s\S]*?\1/g, "")
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""')
    .replace(/#.*$/gm, "");
}

export type ChallengeVerdict =
  /** The runner could not run anything. Not an attempt: nothing is marked. */
  | { kind: "unavailable"; message: string }
  /** The engine refused the program, or it raised an error. */
  | { kind: "error"; feedback: string; error: string; output: string; executionTime: number }
  /** The program ran and was checked. */
  | {
      kind: "graded";
      passed: boolean;
      feedback: string;
      missingRequirements: number;
      output: string;
      error: string;
      executionTime: number;
    };

/**
 * Turns what the engine said into a verdict. An answer is only ever marked
 * wrong when the program actually ran (or was refused for what it contains).
 */
export function judgeChallenge(challenge: ChallengeDefinition, code: string, outcome: EngineOutcome): ChallengeVerdict {
  if (outcome.kind === "unavailable") {
    return { kind: "unavailable", message: outcome.message };
  }

  if (outcome.kind === "rejected") {
    return {
      kind: "error",
      feedback: "This program could not be run. Fix the problem below and check again.",
      error: outcome.error,
      output: "",
      executionTime: 0,
    };
  }

  if (!outcome.success) {
    return {
      kind: "error",
      feedback: "Your program stopped with an error. Fix it and check again.",
      error: outcome.error || "The program did not finish.",
      output: outcome.output,
      executionTime: outcome.executionTime,
    };
  }

  const missing = challenge.requiredPatterns.filter((pattern) => !pattern.test(stripCommentsAndStrings(code))).length;
  const passed = missing === 0;

  return {
    kind: "graded",
    passed,
    missingRequirements: missing,
    feedback: passed
      ? challenge.expected
      : "Your program ran, but it does not do everything the challenge asks for yet.",
    output: outcome.output,
    error: outcome.error,
    executionTime: outcome.executionTime,
  };
}
