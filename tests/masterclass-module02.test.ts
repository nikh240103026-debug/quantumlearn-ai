import { describe, expect, it } from "vitest";

import { MASTERCLASS_CONTENT } from "@/data/masterclassContent";
import { expectation, parseObservable, qubitReport, totalVariation } from "@/lib/quantum/analysis";
import { CHALLENGES, checkChallenge } from "@/lib/quantum/challenges";
import { createDocument, flattenCircuit } from "@/lib/quantum/circuit";
import { simulate, type EngineResult } from "@/lib/quantum/engine";
import { formatAngle } from "@/lib/quantum/expr";
import { getTemplate } from "@/lib/quantum/templates";
import type { CircuitGate } from "@/lib/quantum/types";

/*
 * Recomputes the Module 02 (L011–L022) answers instead of trusting the text:
 * lab readings with the Lab's own engine, quiz numbers with plain arithmetic.
 */

type Step = string | [gate: string, angle: string] | { gate: string; basis: "X" | "Y" };

const ops = (...steps: Step[]): CircuitGate[] =>
  steps.map((step, column) => {
    const base = { id: `g${column}`, qubit: 0, column };
    if (typeof step === "string") return { ...base, gate: step } as CircuitGate;
    if (Array.isArray(step)) return { ...base, gate: step[0], params: [step[1]] } as CircuitGate;
    return { ...base, ...step } as CircuitGate;
  });

const run = (...steps: Step[]) => simulate(1, flattenCircuit(ops(...steps), [], {}), {});
const bloch = (result: EngineResult) => qubitReport(result, 0);
const percent = (p: number, digits = 2) => `${(p * 100).toFixed(digits)}%`;
/** An amplitude as the State tab prints it. */
const amplitude = (result: EngineResult, index: number) => {
  const { re, im } = result.branches[0];
  const part = (v: number) => (Math.abs(v) < 1e-5 ? "0" : v.toFixed(4));
  return `${part(re[index])} ${im[index] < 0 ? "−" : "+"} ${part(Math.abs(im[index]))}i`;
};

/** The marked lab answer contains every computed reading. */
function labShows(code: string, ...readings: string[]) {
  const { options, answer } = MASTERCLASS_CONTENT[code].lab;
  for (const reading of readings) expect(options[answer], code).toContain(reading);
}

/** The marked quiz option is the computed value (− as typed in the text). */
function quizSays(code: string, question: number, expected: string) {
  const [, options, answer] = MASTERCLASS_CONTENT[code].quiz[question - 1];
  expect(options[answer], `${code} question ${question}`).toBe(expected);
}

const number = (value: number, digits = 4) => {
  const rounded = Number(value.toFixed(digits));
  return `${rounded < 0 ? "−" : ""}${Math.abs(rounded).toLocaleString("en-US", { maximumFractionDigits: digits })}`;
};

describe("Module 02 lab answers, run in the Lab engine", () => {
  it("L011: X leaves |+⟩ where it is", () => {
    const result = run("H", "X");
    labShows("L011", percent(result.probabilities[1], 0), `x ${bloch(result).bloch.x.toFixed(3)}`);
  });

  it("L012: every listed angle has the z it claims, and only the answer gives 10%", () => {
    const { options, answer } = MASTERCLASS_CONTENT.L012.lab;
    options.forEach((option, index) => {
      const [angle, z] = option.split(", with z ");
      const result = run(["RY", angle]);
      expect(bloch(result).bloch.z.toFixed(3), option).toBe(z);
      expect(percent(result.probabilities[1]) === "10.00%", option).toBe(index === answer);
    });
  });

  it("L013: the |1⟩ amplitude", () => {
    const result = run(["RY", "2*acos(0.6)"]);
    expect(amplitude(result, 0)).toBe("0.6000 + 0i");
    labShows("L013", amplitude(result, 1), result.probabilities[1].toFixed(4));
  });

  it("L014: a global phase between two H gates", () => {
    const result = run("H", ["GPHASE", "pi/2"], "H");
    labShows("L014", `State: |0⟩ ${amplitude(result, 0)}`, `|0⟩ ${percent(result.probabilities[0])}`);
  });

  it("L015 and L020: the Bloch rotations template", () => {
    const { ops: circuit, blocks } = getTemplate("bloch-rotations")!.document;
    const at = (theta: number, phi: number) => simulate(1, flattenCircuit(circuit, blocks, { theta, phi }), {});

    const tilted = bloch(at(2.0944, -1.5708));
    labShows("L015", `y ${tilted.bloch.y.toFixed(3)}`, `z ${tilted.bloch.z.toFixed(3)}`, `P1 ${tilted.probabilityOne.toFixed(3)}`);

    const minus = at(Math.PI / 2, Math.PI);
    labShows("L020", expectation(minus, parseObservable("X0", 1)).toFixed(6), "along −x");
  });

  it("L016: one two-gate circuit reaches |−i⟩, and every option's phase is right", () => {
    const names: Record<string, string> = { H: "H", S: "S", "S†": "SDG", Z: "Z" };
    const pairs = Object.keys(names).flatMap((a) => Object.keys(names).map((b) => [a, b]));
    const solving = pairs.filter(([a, b]) => bloch(run(names[a], names[b])).bloch.y < -0.999);
    expect(solving).toEqual([["H", "S†"]]);
    labShows("L016", "H then S†");
    for (const option of MASTERCLASS_CONTENT.L016.lab.options) {
      const [, a, b, phase] = option.match(/^(\S+) then (\S+), with phase (\S+)$/)!;
      const { re, im } = run(names[a], names[b]).branches[0];
      expect(formatAngle(Math.atan2(im[1], re[1])), option).toBe(phase);
    }
  });

  it("L017: branches and arrow length after RY(π/3), M", () => {
    const result = run(["RY", "pi/3"], "M");
    labShows(
      "L017",
      `c=0 · ${percent(result.classical["0"], 1)}`,
      `c=1 · ${percent(result.classical["1"], 1)}`,
      `|r| ${bloch(result).length.toFixed(3)}`,
    );
  });

  it("L019: Mx on |−⟩", () => {
    const result = run("X", "H", { gate: "M", basis: "X" });
    labShows("L019", `c=1 ${percent(result.classical["1"], 1)}`, `bars at ${percent(result.probabilities[0])} each`);
  });

  it("L021: the Ramsey template at column 11 and at the end", () => {
    const { ops: circuit, noise } = getTemplate("ramsey-dephasing")!.document;
    const upTo = (column: number) => simulate(1, flattenCircuit(circuit.filter((op) => op.column < column), [], {}), { noise });
    labShows("L021", `|r| ${bloch(upTo(11)).length.toFixed(3)}`, `|1⟩ ${percent(upTo(12).probabilities[1])}`);
  });

  it("L022: only the marked sequence solves the challenge", () => {
    const challenge = CHALLENGES.find((c) => c.id === "x-from-hs")!;
    const { options, answer } = MASTERCLASS_CONTENT.L022.lab;
    expect(options.map((option) => checkChallenge(challenge, createDocument(1, ops(...option.split(", ")))).passed)).toEqual(
      options.map((_, index) => index === answer),
    );
  });
});

describe("Module 02 quiz numbers", () => {
  it("match the calculation", () => {
    const deg = Math.PI / 180;
    const standardError = (p: number, shots: number) => Math.sqrt((p * (1 - p)) / shots);

    quizSays("L012", 1, number((-0.28) ** 2));
    quizSays("L012", 3, "2π/3");
    expect(Math.sin(Math.PI / 3) ** 2).toBeCloseTo(0.75);

    quizSays("L013", 2, `Divide by ${Math.hypot(5, 12)}`);
    quizSays("L013", 3, `θ = 60° and P(1) = ${number(Math.sin(30 * deg) ** 2)}`);

    quizSays("L015", 2, `(${number(Math.sin(120 * deg), 3)}, 0, ${number(Math.cos(120 * deg), 3)})`);
    quizSays("L015", 3, number((1 + 0.6) / 2));
    quizSays("L015", 4, `θ = ${number(Math.acos(0.5) / deg, 0)}°, φ = ${number(Math.atan2(0.866, 0) / deg, 0)}°`);

    quizSays("L016", 2, number((1 + Math.cos(120 * deg)) / 2));

    quizSays("L018", 1, number(standardError(0.2, 400)));
    quizSays("L018", 2, `${(2 / 0.5) ** 2} times`);
    quizSays("L018", 3, number(0.25 / 0.02 ** 2));
    const sigmas = (ones: number, shots: number) => Math.abs(ones / shots - 0.25) / standardError(0.25, shots);
    expect(sigmas(350, 1000)).toBeGreaterThan(7);
    for (const [ones, shots] of [[31, 100], [268, 1000], [25200, 100000]]) expect(sigmas(ones, shots)).toBeLessThan(1.5);
    quizSays("L018", 5, totalVariation([0.75, 0.25], [0.77, 0.23]).toFixed(4));

    quizSays("L019", 1, number((0.28 + 0.96) ** 2 / 2));
    quizSays("L019", 3, `${number((1 + 0.6) / 2)}, ${number(1 / 2)} and ${number((1 + 0.8) / 2)}`);

    quizSays("L020", 1, number(0.65 - 0.35));
    quizSays("L020", 3, number((200 - 800) / 1000));
    quizSays("L020", 4, number(Math.sqrt(1 / 2500)));

    quizSays("L021", 3, number((1 + 0.6 ** 2) / 2));
    quizSays("L021", 4, `x drops to ${number(Math.sqrt(1 - 0.19))}, and the populations stay at 0.5 and 0.5`);
    quizSays("L021", 5, number((1 + 0.6) / 2));

    quizSays("L022", 2, percent((1 + 0.8) / 2));
  });

  it("matches the engine where the question is about a circuit", () => {
    expect(run("H", "Z", "H").probabilities[1]).toBeCloseTo(1); // L014 question 3
    expect(run("H", ["GPHASE", "pi"], "H").probabilities[0]).toBeCloseTo(1);
    expect(bloch(run("H", "S", "SDG", "SDG")).bloch.y).toBeCloseTo(-1); // L016 question 3
    expect(bloch(run("H", "X")).bloch.x).toBeCloseTo(1); // L016 question 5
    for (const gate of ["Z", "Y", "S"]) expect(bloch(run("H", gate)).bloch.x, gate).toBeLessThan(0.5);
    expect(run("H", "M", "H").probabilities[0]).toBeCloseTo(0.5); // L017 question 3
    expect(run("H", "S", { gate: "M", basis: "Y" }).classical["0"]).toBeCloseTo(1); // L019 question 2
    expect(run("H", "S", "SDG", "H", "M").classical["0"]).toBeCloseTo(1);
    expect(run("H", "S", "S", "H", "M").classical["1"]).toBeCloseTo(1);
    expect(bloch(run(["RX", "pi/2"])).bloch.y).toBeCloseTo(-1); // L022 question 5

    const relativePhase = CHALLENGES.find((c) => c.id === "minus-state")!; // L022 question 3
    const result = checkChallenge(relativePhase, createDocument(1, ops("Y", "H")));
    expect(result.passed).toBe(false);
    expect(result.message).toContain("100.00%");
    expect(result.problems.join(" ")).toContain("Not allowed here: Y");
  });
});
