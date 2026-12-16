import { describe, expect, it } from "vitest";

import { tokenizePython } from "@/lib/python-highlight";
import { codingTutorials } from "@/lib/coding-tutorials";
import { codeExamples } from "@/components/coding/CodeExamples";

// The editor paints tokens under a transparent textarea, so the tokens
// must rebuild the source exactly or the colours drift from the caret.
function roundTrip(source: string) {
  return tokenizePython(source)
    .map((token) => token.text)
    .join("");
}

const kinds = (source: string) =>
  tokenizePython(source)
    .filter((token) => token.text.trim())
    .map((token) => `${token.kind}:${token.text.trim()}`);

describe("python highlighter", () => {
  it("rebuilds every example and tutorial exactly", () => {
    const sources = [
      ...codeExamples.map((example) => example.code),
      ...codingTutorials.flatMap((tutorial) => tutorial.steps.map((step) => step.code)),
    ];
    for (const source of sources) expect(roundTrip(source)).toBe(source);
  });

  it("rebuilds awkward input exactly", () => {
    const awkward = [
      "",
      "x = '''unterminated\nstill string",
      's = "no end\nprint(1)',
      "f'{x!r:>10}' + rb'\x00' # note",
      "@qml.qnode(dev)\ndef circuit(theta=0.5e-3j):\n\treturn qml.probs(wires=[0, 1])",
      "a = .5 + 0x1F + 1_000 ∑ ünïcode",
      "\r\n\t  \n",
    ];
    for (const source of awkward) expect(roundTrip(source)).toBe(source);
  });

  it("labels common Python", () => {
    expect(kinds("from qiskit import QuantumCircuit")).toEqual([
      "keyword:from",
      "plain:qiskit",
      "keyword:import",
      "class:QuantumCircuit",
    ]);
    expect(kinds("qc.h(0)  # Hadamard")).toEqual([
      "plain:qc",
      "operator:.",
      "function:h",
      "operator:(",
      "number:0",
      "operator:)",
      "comment:# Hadamard",
    ]);
    expect(kinds('print("hi", True)')).toEqual([
      "builtin:print",
      "operator:(",
      'string:"hi"',
      "operator:,",
      "constant:True",
      "operator:)",
    ]);
    expect(kinds("def bell():")[1]).toBe("function:bell");
    expect(kinds("# a 'quote' inside\nx")).toEqual(["comment:# a 'quote' inside", "plain:x"]);
  });

  it("handles a large file quickly", () => {
    const big = codeExamples.map((example) => example.code).join("\n").repeat(400);
    const started = performance.now();
    expect(roundTrip(big)).toBe(big);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

/* ------------------------------------------------------------------ */
/* Runner unavailable vs wrong answer                                  */
/* ------------------------------------------------------------------ */

import { classifyEngineResponse, classifyHealth, RUNNER_PAUSED_MESSAGE } from "@/lib/coding-engine";
import { findChallenge, judgeChallenge } from "@/lib/coding/challenge-grading";

describe("code runner answers", () => {
  it("treats a missing sandbox (503) as unavailable, not as a failed program", () => {
    const outcome = classifyEngineResponse(503, { detail: "Code execution sandbox is not available." });
    expect(outcome).toMatchObject({ kind: "unavailable", reason: "paused", message: RUNNER_PAUSED_MESSAGE });
  });

  it("treats every infrastructure failure as unavailable", () => {
    for (const [status, body] of [
      [500, { detail: "boom" }],
      [502, null], // gateway page, not JSON
      [504, null],
      [401, { detail: "Invalid API key." }], // our key, not the learner's code
      [403, { detail: "Forbidden" }],
      [404, null],
      [200, null], // 200 with a body we cannot read
      [200, { output: "no success flag" }],
    ] as const) {
      expect(classifyEngineResponse(status, body).kind, `HTTP ${status}`).toBe("unavailable");
    }
  });

  it("says busy when the runner is full", () => {
    expect(classifyEngineResponse(503, { detail: "The code runner is busy. Please try again in a moment." })).toMatchObject({
      kind: "unavailable",
      reason: "busy",
    });
    expect(classifyEngineResponse(429, {})).toMatchObject({ kind: "unavailable", reason: "busy" });
  });

  it("keeps a refused program (400) as the learner's problem", () => {
    expect(classifyEngineResponse(400, { detail: "Importing os is not allowed." })).toEqual({
      kind: "rejected",
      status: 400,
      error: "Importing os is not allowed.",
    });
  });

  it("reads a finished run, passed or failed", () => {
    expect(classifyEngineResponse(200, { success: true, output: "hi", error: "", executionTime: 12 })).toEqual({
      kind: "ran",
      success: true,
      output: "hi",
      error: "",
      executionTime: 12,
    });
    expect(classifyEngineResponse(200, { success: false, output: "", error: "NameError" })).toMatchObject({
      kind: "ran",
      success: false,
      error: "NameError",
    });
  });

  it("reads the engine's health report", () => {
    expect(classifyHealth({ codeExecution: "process" })).toEqual({ engine: "ready", codeExecution: "ready" });
    expect(classifyHealth({ codeExecution: "docker" }).codeExecution).toBe("ready");
    expect(classifyHealth({ codeExecution: "disabled" })).toEqual({ engine: "ready", codeExecution: "paused" });
    expect(classifyHealth({ codeExecution: "checking" }).codeExecution).toBe("unknown");
    expect(classifyHealth(null)).toEqual({ engine: "starting", codeExecution: "unknown" });
  });
});

describe("challenge grading", () => {
  const challenge = findChallenge("create-qubit")!;
  const correct = "from qiskit import QuantumCircuit\nqc = QuantumCircuit(1)\nprint(qc)";
  const ran = (success: boolean, error = "") =>
    ({ kind: "ran", success, output: success ? "q: " : "", error, executionTime: 5 }) as const;

  it("never marks an answer wrong when the runner is unavailable", () => {
    for (const body of [{ detail: "Code execution sandbox is not available." }, null]) {
      const verdict = judgeChallenge(challenge, correct, classifyEngineResponse(503, body));
      expect(verdict.kind).toBe("unavailable");
      expect(verdict).not.toHaveProperty("passed");
    }
  });

  it("passes a correct answer that ran", () => {
    expect(judgeChallenge(challenge, correct, ran(true))).toMatchObject({ kind: "graded", passed: true });
  });

  it("fails a wrong answer that ran", () => {
    const verdict = judgeChallenge(challenge, correct.replace("(1)", "(2)"), ran(true));
    expect(verdict).toMatchObject({ kind: "graded", passed: false, missingRequirements: 1 });
  });

  it("does not accept the answer written in a comment or a string", () => {
    const sneaky = "from qiskit import QuantumCircuit\n# QuantumCircuit(1)\nprint('QuantumCircuit(1)')";
    expect(judgeChallenge(challenge, sneaky, ran(true))).toMatchObject({ kind: "graded", passed: false });
  });

  it("reports a program that raised as an error, with the traceback", () => {
    expect(judgeChallenge(challenge, correct, ran(false, "NameError: name 'qc' is not defined"))).toMatchObject({
      kind: "error",
      error: "NameError: name 'qc' is not defined",
    });
  });

  it("knows only real challenges", () => {
    expect(findChallenge("nope")).toBeNull();
    expect(findChallenge(42)).toBeNull();
  });
});
