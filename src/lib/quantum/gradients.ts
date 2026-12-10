/**
 * Gradients of ⟨H⟩ with respect to named parameters.
 *
 * The parameter-shift rule gives exact gradients from two extra circuit
 * runs per parameter use, which is how gradients are measured on real
 * hardware: for a gate exp(−iθG/2) with G² = I,
 *   ∂⟨H⟩/∂θ = [⟨H⟩(θ + π/2) − ⟨H⟩(θ − π/2)] / 2.
 * Uses that don't fit the rule (controlled rotations, uses inside blocks)
 * fall back to a central finite difference, and are reported as such.
 */

import type { CircuitDocument, CircuitGate, NoiseModel } from "./types";
import { flattenCircuit } from "./circuit";
import { simulate } from "./engine";
import { expectation, type PauliTerm } from "./analysis";
import { evaluateExpression, expressionSymbols } from "./expr";

const SHIFTABLE = new Set(["RX", "RY", "RZ", "P", "RXX", "RYY", "RZZ"]);
const FD_STEP = 1e-4;

export type GradientEntry = {
  name: string;
  value: number;
  /** How the gradient was obtained. */
  method: "parameter-shift" | "finite-difference" | "mixed" | "unused";
  evaluations: number;
};

type Context = {
  doc: CircuitDocument;
  terms: PauliTerm[];
  noise?: NoiseModel | null;
};

function evaluate(context: Context, ops: CircuitGate[], symbols: Record<string, number>): number {
  const flat = flattenCircuit(ops, context.doc.blocks, symbols);
  return expectation(simulate(context.doc.qubits, flat, { noise: context.noise }), context.terms);
}

/** Every top-level use of `name`: which op, which angle, and d(angle)/d(name). */
function occurrences(doc: CircuitDocument, name: string, symbols: Record<string, number>) {
  const list: Array<{ op: CircuitGate; index: number; slope: number; linear: boolean }> = [];

  for (const op of doc.ops) {
    (op.params ?? []).forEach((param, index) => {
      if (typeof param !== "string" || !expressionSymbols(param).includes(name)) return;
      const at = (v: number) => evaluateExpression(param, { ...symbols, [name]: v });
      const x = symbols[name];
      const slope = (at(x + FD_STEP) - at(x - FD_STEP)) / (2 * FD_STEP);
      const curvature = at(x + 0.1) - 2 * at(x) + at(x - 0.1);
      list.push({ op, index, slope, linear: Math.abs(curvature) < 1e-9 });
    });
  }

  return list;
}

function usedInBlocks(doc: CircuitDocument, name: string): boolean {
  return doc.blocks.some((block) =>
    block.ops.some((op) => (op.params ?? []).some((p) => typeof p === "string" && expressionSymbols(p).includes(name))),
  );
}

/** Gradient of ⟨H⟩ for each named parameter. */
export function gradient(context: Context, names: string[], symbols: Record<string, number>): GradientEntry[] {
  const { doc } = context;

  return names.map((name) => {
    // Uses hidden inside blocks: differentiate the whole symbol numerically.
    if (usedInBlocks(doc, name)) {
      const plus = evaluate(context, doc.ops, { ...symbols, [name]: symbols[name] + FD_STEP });
      const minus = evaluate(context, doc.ops, { ...symbols, [name]: symbols[name] - FD_STEP });
      return { name, value: (plus - minus) / (2 * FD_STEP), method: "finite-difference", evaluations: 2 };
    }

    const uses = occurrences(doc, name, symbols);
    if (!uses.length) return { name, value: 0, method: "unused", evaluations: 0 };

    let value = 0;
    let shifted = 0;
    let numeric = 0;

    for (const use of uses) {
      const angle = evaluateExpression(use.op.params![use.index] as string, symbols);
      const shiftable =
        SHIFTABLE.has(use.op.gate) && !use.op.controls?.length && !use.op.negControls?.length && use.linear;
      const delta = shiftable ? Math.PI / 2 : FD_STEP;

      const withAngle = (a: number) =>
        doc.ops.map((op) =>
          op.id === use.op.id
            ? { ...op, params: op.params!.map((p, i) => (i === use.index ? a : p)) }
            : op,
        );

      const plus = evaluate(context, withAngle(angle + delta), symbols);
      const minus = evaluate(context, withAngle(angle - delta), symbols);
      const dAngle = shiftable ? (plus - minus) / 2 : (plus - minus) / (2 * delta);

      value += use.slope * dAngle;
      if (shiftable) shifted++;
      else numeric++;
    }

    return {
      name,
      value,
      method: numeric === 0 ? "parameter-shift" : shifted === 0 ? "finite-difference" : "mixed",
      evaluations: 2 * uses.length,
    };
  });
}

/**
 * ⟨H⟩ estimated from a finite number of shots per Pauli term, the way a
 * real device measures it: each term gives ±1 outcomes with
 * P(+1) = (1 + ⟨P⟩)/2.
 */
export function sampledExpectation(
  exactTerms: Array<{ coefficient: number; value: number; identity: boolean }>,
  shots: number,
  random: () => number = Math.random,
): number {
  let total = 0;
  for (const term of exactTerms) {
    if (term.identity) {
      total += term.coefficient;
      continue;
    }
    const p = Math.min(1, Math.max(0, (1 + term.value) / 2));
    let plus = 0;
    if (shots > 200) {
      // Normal approximation of the binomial for speed.
      const mean = shots * p;
      const sd = Math.sqrt(shots * p * (1 - p));
      const u = Math.max(1e-12, random());
      const v = random();
      const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      plus = Math.min(shots, Math.max(0, Math.round(mean + sd * z)));
    } else {
      for (let s = 0; s < shots; s++) if (random() < p) plus++;
    }
    total += term.coefficient * ((2 * plus) / shots - 1);
  }
  return total;
}
