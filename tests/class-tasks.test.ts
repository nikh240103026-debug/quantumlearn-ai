import { describe, expect, it } from "vitest";

import { assignmentToChallenge, createAssignment, encodeAssignment } from "@/lib/quantum/assignments";
import { challengeDocument } from "@/lib/quantum/challenges";
import { createDocument, parseDocument } from "@/lib/quantum/circuit";
import { checkTask, learnerTask, MAX_TASK_LENGTH, readTask } from "@/lib/quantum/class-tasks";
import type { CircuitDocument, CircuitGate } from "@/lib/quantum/types";

const h: CircuitGate = { id: "a", gate: "H", qubit: 0, column: 0 };
const cx: CircuitGate = { id: "b", gate: "X", qubit: 1, column: 1, controls: [0] };
const doc = (ops: CircuitGate[], qubits = 2): CircuitDocument => ({ ...createDocument(qubits), ops });
const options = { title: "Bell", goal: "Make a Bell pair", check: "state" as const, startColumns: 0, hints: ["Start with H"], explanation: "Entangled.", showSolution: false };
const make = (extra: Partial<Parameters<typeof createAssignment>[1]> = {}) => createAssignment(doc([h, cx]), { ...options, ...extra });
// The same trip a circuit takes: browser, JSON, server.
const sent = (ops: CircuitGate[], extra: Partial<CircuitDocument> = {}) => parseDocument(JSON.parse(JSON.stringify({ ...doc(ops), ...extra })));

describe("class lab tasks", () => {
  it("reads a whole link or just its code, always as the same task", () => {
    const code = encodeAssignment(make());
    const fromLink = readTask(`  https://www.quantumlearnai.app/quantum-lab#assignment=${code} `);
    expect(fromLink.assignment.title).toBe("Bell");
    expect(readTask(code).task).toBe(fromLink.task);
    expect(readTask(fromLink.task).task).toBe(fromLink.task);
  });

  it("refuses anything that isn't a task", () => {
    const empty = encodeAssignment({ ...make(), reference: [] });
    for (const bad of ["", "https://example.com", "not a link", "abcd", "x".repeat(MAX_TASK_LENGTH + 1), empty]) {
      expect(() => readTask(bad), bad.slice(0, 20)).toThrow();
    }
  });

  it("never sends learners the answer", () => {
    const hidden = learnerTask(readTask(encodeAssignment(make())).assignment, "class-1");
    expect(hidden).not.toHaveProperty("check");
    expect(hidden).not.toHaveProperty("solution");
    expect(hidden.explanation).toBe("");
    expect(JSON.stringify(hidden)).not.toContain('"controls"');
    expect(learnerTask(make({ showSolution: true }), "class-1").solution).toHaveLength(2);
  });

  it("passes a right circuit and fails a wrong one", () => {
    const { assignment } = readTask(encodeAssignment(make()));
    expect(checkTask(assignment, sent([h, cx])).passed).toBe(true);
    expect(checkTask(assignment, sent([h])).passed).toBe(false);
    expect(checkTask(assignment, sent([], { qubits: 3 })).passed).toBe(false);
  });

  it("holds learners to the given gates and the gate limit", () => {
    const { assignment } = readTask(encodeAssignment(make({ startColumns: 1, maxGates: 1 })));
    const start = challengeDocument(assignmentToChallenge(assignment, "task")).ops;
    expect(start).toHaveLength(1);
    expect(checkTask(assignment, sent([...start, cx])).passed).toBe(true);
    // Moving a given gate along the wire is fine; removing it isn't.
    expect(checkTask(assignment, sent([h, cx])).passed).toBe(false);
    // Calling your own gates "locked" doesn't hide them from the limit.
    const extra = [{ ...h, id: "locked-7", qubit: 1, column: 3 }, { ...h, id: "locked-8", qubit: 1, column: 4 }];
    expect(checkTask(assignment, sent([...start, cx, ...extra])).problems.join()).toContain("at most 1");
  });

  it("turns away circuits that would be slow to check", () => {
    const many = Array.from({ length: 501 }, (_, i) => ({ ...h, id: `g${i}`, column: i % 50 }));
    expect(checkTask(make(), { ...doc(many) }).message).toContain("500");
    const measured = Array.from({ length: 11 }, (_, i) => ({ id: `m${i}`, gate: "M" as const, qubit: 0, column: i }));
    expect(checkTask(make(), { ...doc(measured) }).message).toContain("measurements");
  });
});
