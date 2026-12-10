/**
 * Compatibility facade over the v2 engine (engine.ts). Keeps the v1
 * function names used by older callers.
 */

import type { Complex, CircuitGate, CustomGateDefinition, NoiseModel } from "./types";
import { flattenCircuit } from "./circuit";
import { representativeState, simulate } from "./engine";

export { basisLabel } from "./engine";

export type SimulationResult = {
  /** One measurement trajectory (the exact state when there are no M gates). */
  state: Complex[];
  /** Exact outcome probabilities over all measurement branches. */
  probabilities: number[];
  /** True when M/RESET gates collapsed the state. */
  collapsed: boolean;
  /** True if the branch limit forced sampled collapse, or noise used trajectories. */
  approximate: boolean;
};

export function createInitialState(qubits: number): Complex[] {
  return Array.from({ length: 2 ** qubits }, (_, i) => ({ re: i === 0 ? 1 : 0, im: 0 }));
}

export function simulateCircuitDetailed(
  qubits: number,
  circuit: CircuitGate[],
  random: () => number = Math.random,
  context: {
    blocks?: CustomGateDefinition[];
    params?: Record<string, number>;
    noise?: NoiseModel | null;
  } = {},
): SimulationResult {
  const flat = flattenCircuit(circuit, context.blocks ?? [], context.params ?? {});
  const result = simulate(qubits, flat, { random, noise: context.noise });

  return {
    state: representativeState(result, random) ?? createInitialState(qubits).map(() => ({ re: 0, im: 0 })),
    probabilities: result.probabilities,
    collapsed: result.collapsed,
    approximate: result.approximate,
  };
}

export function simulateCircuit(qubits: number, circuit: CircuitGate[]): Complex[] {
  return simulateCircuitDetailed(qubits, circuit).state;
}

export function calculateProbabilities(state: Complex[]): number[] {
  return state.map((value) => value.re * value.re + value.im * value.im);
}

export function formatComplex(value: Complex, digits = 3): string {
  const threshold = 10 ** -(digits + 2);
  const re = Math.abs(value.re) < threshold ? 0 : value.re;
  const im = Math.abs(value.im) < threshold ? 0 : value.im;

  if (im === 0) return re.toFixed(digits);
  if (re === 0) return `${im.toFixed(digits)}i`;

  return `${re.toFixed(digits)} ${im >= 0 ? "+" : "−"} ${Math.abs(im).toFixed(digits)}i`;
}
