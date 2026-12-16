import { describe, expect, it } from "vitest";

import { auditBank, publishProblem, structuralProblems, templateStem, type BankQuestion } from "@/lib/practice/question-quality";

const H = "H maps |0⟩ to (|0⟩+|1⟩)/√2";
const X = "X swaps |0⟩ and |1⟩";
const Y = "Y flips the computational basis with phase factors ±i";
const CIRCUIT = "The circuit model represents computation as gates on qubits";

const q = (id: string, question: string, options: string[], correctAnswer: number): BankQuestion => ({
  id,
  question,
  options,
  correctAnswer,
  explanation: "Because.",
});

// The two stems from the review, and the honest questions their options came from.
const bank: BankQuestion[] = [
  q("t1", "A learner is applying the idea of Circuit model to a quantum system. Which statement is the most accurate conclusion?", [H, X, CIRCUIT, Y], 2),
  q(
    "t2",
    "An engineer is reasoning about a system where circuit depth is relevant. Which statement should be used as the technically correct basis for the analysis?",
    [X, H, Y, CIRCUIT],
    3,
  ),
  q("h", "What does H do to |0⟩?", [H, "It leaves |0⟩ unchanged", "It maps |0⟩ to |1⟩", "It measures the qubit"], 0),
  q("x", "What does the X gate do?", ["It adds a phase of i to |1⟩", X, "It entangles two qubits", "It measures the qubit"], 1),
];

describe("practice question quality", () => {
  it("recognises the generator's template stems", () => {
    expect(templateStem(bank[0].question)).toBe("learner-applying");
    expect(templateStem(bank[1].question)).toBe("engineer-reasoning");
    expect(templateStem("Which statement is true?")).toBe("no-subject");
    expect(templateStem("What does H do to |0⟩?")).toBeNull();
    expect(templateStem("Which statement about Grover's algorithm is true?")).toBeNull();
  });

  it("finds wrong options that are right answers elsewhere", () => {
    const findings = Object.fromEntries(auditBank(bank).map((finding) => [finding.id, finding]));
    expect(findings.t1.unfair).toBe(true);
    expect(findings.t1.trueDistractors).toEqual(expect.arrayContaining([H, X]));
    expect(findings.t2.unfair).toBe(true);
    // Reworded copy: same four options, different stem.
    expect(findings.t1.sameOptionsAs).toEqual(["t2"]);
    // Honest questions are fine.
    expect(findings.h.unfair).toBe(false);
    expect(findings.x.unfair).toBe(false);
  });

  it("still flags template stems built from shared options when the answer key is missing", () => {
    const noKey = bank.map((question) => ({ ...question, correctAnswer: null }));
    // Four questions sharing a pool of options.
    const pool = [...noKey, { ...noKey[0], id: "t3" }, { ...noKey[1], id: "t4" }];
    const findings = auditBank(pool);
    expect(findings.find((finding) => finding.id === "t1")?.unfair).toBe(true);
    expect(findings.find((finding) => finding.id === "h")?.unfair).toBe(false);
  });

  it("checks the shape of a question", () => {
    expect(structuralProblems(bank[2])).toEqual([]);
    expect(structuralProblems({ ...bank[2], options: [H, H.toUpperCase() + ".", "a", "b"] })).toHaveLength(1);
    expect(structuralProblems({ ...bank[2], options: [H, "a", "b"] })[0]).toMatch(/exactly 4/);
    expect(structuralProblems({ ...bank[2], correctAnswer: 4 })[0]).toMatch(/out of range/);
    expect(structuralProblems({ ...bank[2], explanation: " " })[0]).toMatch(/explanation/);
  });

  it("refuses to publish an unfair question, and accepts a fair one", () => {
    expect(publishProblem(bank[0], bank.slice(2))).toMatch(/template/);
    const sneaky = q("s", "What is true of the Hadamard gate?", ["It is not unitary", X, H, "It is diagonal"], 2);
    expect(publishProblem(sneaky, bank.slice(2))).toMatch(/X swaps/);
    const fair = q("f", "Which gate maps |0⟩ to |1⟩?", ["X", "H", "Z", "S"], 0);
    expect(publishProblem(fair, bank)).toBeNull();
  });
});
