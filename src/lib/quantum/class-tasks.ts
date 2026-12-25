/**
 * Lab tasks inside a class: the same assignments teachers share as links,
 * but kept and checked on the server, so learners never receive the answer.
 */

import { assignmentToChallenge, ASSIGNMENT_HASH, decodeAssignment, encodeAssignment, type Assignment } from "./assignments";
import { challengeDocument, checkChallenge, type Challenge, type ChallengeResult } from "./challenges";
import type { CircuitDocument, CircuitGate } from "./types";

export const MAX_TASK_LENGTH = 40_000;
/** Far above any class exercise; keeps one check cheap for the server. */
export const MAX_TASK_OPS = 500;
const MAX_COLLAPSES = 10;

/** Reads an assignment link (or just its code). Throws with a readable message. */
export function readTask(input: string): { assignment: Assignment; task: string } {
  const text = input.trim();
  const code = new RegExp(`[#&]${ASSIGNMENT_HASH}=([A-Za-z0-9_-]+)`).exec(text)?.[1] ?? text;
  if (!/^[A-Za-z0-9_-]+$/.test(code)) throw new Error("Paste the assignment link you made in the Quantum Lab.");
  if (code.length > MAX_TASK_LENGTH) throw new Error("This task is too large for a class.");

  const assignment = decodeAssignment(code);
  if (!assignment.reference.length) throw new Error("This task has no solution circuit. Create the link again in the Quantum Lab.");
  if (assignment.reference.length > MAX_TASK_OPS) throw new Error("This task is too large for a class.");
  // Checks that the solution can be simulated before any learner sees it.
  assignmentToChallenge(assignment, "task");

  const task = encodeAssignment(assignment);
  if (task.length > MAX_TASK_LENGTH) throw new Error("This task is too large for a class.");
  return { assignment, task };
}

/** What a learner's browser gets: everything except the answer. */
export type LearnerTask = Omit<Challenge, "check" | "solution"> & { solution?: Challenge["solution"] };

export function learnerTask(assignment: Assignment, id: string): LearnerTask {
  const { check: _check, solution, explanation: _explanation, ...rest } = assignmentToChallenge(assignment, id);
  // The explanation arrives with a correct answer.
  return { ...rest, explanation: "", ...(assignment.showSolution && { solution }) };
}

const fingerprint = (op: Partial<CircuitGate>) => {
  const { id: _id, column: _column, ...rest } = op;
  return JSON.stringify(Object.entries(rest).filter(([, value]) => value !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
};

/** Checks a learner's circuit on the server. */
export function checkTask(assignment: Assignment, doc: CircuitDocument): ChallengeResult {
  const fail = (message: string): ChallengeResult => ({ passed: false, score: 0, message, problems: [] });
  if (doc.ops.length > MAX_TASK_OPS) return fail(`Use at most ${MAX_TASK_OPS} gates.`);
  if (doc.ops.filter((op) => op.gate === "M" || op.gate === "RESET").length > MAX_COLLAPSES) {
    return fail(`Use at most ${MAX_COLLAPSES} measurements and resets here.`);
  }

  const challenge = assignmentToChallenge(assignment, "task");
  // Gate limits skip the "locked-" gates, so only the real ones may keep that name.
  const given = new Map(challengeDocument(challenge).ops.map((op) => [op.id, fingerprint(op)]));
  let kept = 0;
  const ops = doc.ops.map((op, index) => {
    if (!op.id.startsWith("locked-")) return op;
    if (given.get(op.id) === fingerprint(op)) {
      given.delete(op.id);
      kept++;
      return op;
    }
    return { ...op, id: `own-${index}` };
  });
  if (challenge.lockStart && kept < (challenge.start?.length ?? 0)) {
    return fail("Keep the gates your teacher placed. Open the task again to bring them back.");
  }
  return checkChallenge(challenge, { ...doc, ops });
}
