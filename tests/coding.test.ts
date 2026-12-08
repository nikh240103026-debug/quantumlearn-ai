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
