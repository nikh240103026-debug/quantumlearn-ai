import { describe, expect, it } from "vitest";

import { CHALLENGES, challengeDocument, checkChallenge, solutionDocument } from "@/lib/quantum/challenges";
import { validateCircuit } from "@/lib/quantum/validation";

describe("lab challenges", () => {
  it("has a broad set of challenges with unique ids", () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
  });

  for (const challenge of CHALLENGES) {
    it(`${challenge.id}: the worked solution passes and the empty start does not`, () => {
      const solution = solutionDocument(challenge);
      // Solutions are checked without the "locked-" prefix, so mark the start ops as locked like the UI does.
      const lockedCount = challenge.lockStart ? (challenge.start ?? []).length : 0;
      solution.ops = solution.ops.map((op, index) => (index < lockedCount ? { ...op, id: `locked-${index}` } : op));
      const v = validateCircuit(solution.qubits, solution.columns, solution.ops, solution.blocks, solution.params);
      expect(v.errors, challenge.id).toEqual([]);
      const result = checkChallenge(challenge, solution);
      expect(result.problems, `${challenge.id}: ${result.message}`).toEqual([]);
      expect(result.passed).toBe(true);

      const start = checkChallenge(challenge, challengeDocument(challenge));
      expect(start.passed, challenge.id).toBe(false);
    });
  }
});
