/**
 * Saved IBM chip data for the Quantum Lab's "Real chip" tab.
 *
 * The chip files live in quantum-api/chips/ (see its README): the Python
 * service and this app read the same files, so there is only one copy.
 * index.json is the list of chips; a chip id is only ever looked up in it,
 * never used as a path.
 *
 * This is simulation with saved data from real chips. Nothing runs on
 * real hardware.
 */

import chipIndex from "../../../quantum-api/chips/index.json";

import type { PrimitiveOp } from "./types";
import { conditionBits } from "./circuit";
import { qiskitLine } from "./codegen";

export type ChipEntry = {
  id: string;
  name: string;
  qubits: number;
  summary: string;
  processor: string | null;
  fakeClass: string;
  snapshotDate: string | null;
  skippedQubits: number;
  skippedConnections: number;
};

export type ChipQubitData = {
  /** µs */
  t1: number | null;
  /** µs */
  t2: number | null;
  readoutError: number | null;
  /** ns */
  readoutLength: number | null;
  /** GHz */
  frequency?: number;
  /** Single-qubit gates: error and duration (ns). */
  gates: Record<string, { error: number | null; duration: number | null }>;
  /** Why the qubit is left out, when it is. */
  broken?: string;
};

export type ChipConnection = { from: number; to: number; error: number; duration: number };

export type ChipData = {
  format: number;
  id: string;
  name: string;
  fakeClass: string;
  processor: string | null;
  qubits: number;
  summary: string;
  nativeGates: string[];
  twoQubitGate: string;
  dt: number | null;
  snapshotDate: string | null;
  source: { package: string; version: string; module: string; class: string; license: string };
  skipped: {
    qubits: number[];
    brokenQubits: number[];
    cutOffQubits: number[];
    connections: number;
    connectionPairs: Array<[number, number]>;
  };
  /** [x, y] per qubit; every connection joins two dots one step apart. */
  positions: Array<[number, number]>;
  qubitData: ChipQubitData[];
  /** Working connections, one entry per direction the chip defines. */
  connections: ChipConnection[];
};

export type ChipMetrics = { depth: number; twoQubitGates: number; gates: number };

export type ChipFit = {
  /** Where each circuit qubit starts and ends on the chip. */
  layout: Array<{ qubit: number; start: number; end: number }>;
  /** Every chip qubit the fitted circuit uses, routing-only ones included. */
  activeQubits: number[];
  /** Chip qubits that hold no circuit qubit at the start: used only for routing. */
  routingQubits: number[];
  /** Chip connections with a two-qubit gate on them (pairs, smaller number first). */
  connections: Array<[number, number]>;
  swaps: number;
  /** Native gates with every qubit connected. */
  before: ChipMetrics;
  /** On the chip. */
  after: ChipMetrics;
  nativeGates: string[];
  seed: number;
  fitTimeMs: number;
};

export type ChipRun = {
  shots: number;
  /** App order: qubit 0 is the leftmost bit. */
  counts: Record<string, number>;
  probabilities: number[];
  idealProbabilities: number[];
  /** 100 × (1 − total variation distance). */
  match: number;
  method: "density_matrix" | "statevector";
  activeQubits: number;
  runTimeMs: number;
  estimatedMs?: number;
};

export type ChipViewResult = {
  success: true;
  chip: string;
  chipName: string;
  qubits: number;
  fit: ChipFit;
  run: ChipRun | null;
  /** Why the noisy run didn't start (the fit is still there). */
  runSkipped: string | null;
};

export const CHIPS: readonly ChipEntry[] = chipIndex.chips;

export function isChipId(value: unknown): value is string {
  return typeof value === "string" && CHIPS.some((chip) => chip.id === value);
}

export function getChip(id: string): ChipEntry | undefined {
  return CHIPS.find((chip) => chip.id === id);
}

/** Qubits a circuit can use: the chip's qubits minus the broken ones left out. */
export function workingQubits(chip: Pick<ChipEntry, "qubits" | "skippedQubits">): number {
  return chip.qubits - chip.skippedQubits;
}

/** The 5-qubit chip, or the smallest one the circuit fits on. */
export function defaultChipFor(qubits: number): ChipEntry {
  return CHIPS.find((chip) => workingQubits(chip) >= qubits) ?? CHIPS[CHIPS.length - 1];
}

/** Fitting limit (circuit qubits). */
export const MAX_CHIP_FIT_QUBITS = 12;
/** Noisy-run limits; the service has the last word (it also checks time). */
export const MAX_CHIP_RUN_QUBITS = 8;
export const MAX_CHIP_RUN_SHOTS = 10_000;

/* Each chip's full data, loaded only when the tab needs it. */
const LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
  manila: () => import("../../../quantum-api/chips/manila.json"),
  lagos: () => import("../../../quantum-api/chips/lagos.json"),
  guadalupe: () => import("../../../quantum-api/chips/guadalupe.json"),
  miami: () => import("../../../quantum-api/chips/miami.json"),
  kingston: () => import("../../../quantum-api/chips/kingston.json"),
};

export const CHIP_LOADER_IDS = Object.keys(LOADERS);

export async function loadChipData(id: string): Promise<ChipData> {
  if (!isChipId(id) || !LOADERS[id]) throw new Error("Unknown chip.");
  return (await LOADERS[id]()).default as ChipData;
}

/* ------------------------------------------------------------------ */
/* Circuit checks                                                      */
/* ------------------------------------------------------------------ */

/** Changes whenever the circuit the chip view would send changes. */
export function circuitSignature(qubits: number, flat: PrimitiveOp[]): string {
  return JSON.stringify([qubits, flat.map(({ id: _id, ...op }) => op)]);
}

/** Operations the chip view can fit: anything but measurements and barriers. */
export function hasGates(flat: PrimitiveOp[]): boolean {
  return flat.some((op) => op.gate !== "M" && op.gate !== "BARRIER");
}

function touched(op: PrimitiveOp): number[] {
  return [op.qubit, ...(op.target2 !== undefined ? [op.target2] : []), ...(op.controls ?? [])];
}

/** Why this version can't fit the circuit, or null. Same rules as the service. */
export function unsupportedReason(flat: PrimitiveOp[]): string | null {
  if (flat.some((op) => op.gate === "RESET")) {
    return "The Real chip view doesn't support RESET yet. Remove the reset gates, or run this circuit on Qiskit, Cirq or PennyLane.";
  }
  if (flat.some((op) => op.condition)) {
    return "The Real chip view doesn't support classically conditioned gates yet. Remove the conditions, or run this circuit on Qiskit, Cirq or PennyLane.";
  }
  const ordered = flat.filter((op) => op.gate !== "BARRIER").sort((a, b) => a.column - b.column || a.qubit - b.qubit);
  const midCircuit = ordered.some(
    (op, index) =>
      op.gate === "M" &&
      ordered.slice(index + 1).some((later) => touched(later).includes(op.qubit) || (later.condition ? conditionBits(later.condition).includes(op.qubit) : false)),
  );
  if (midCircuit) {
    return "The Real chip view doesn't support mid-circuit measurement yet (an M gate followed by more gates on the same qubit). Keep measurements at the end of the circuit.";
  }
  return null;
}

/** Pairs of circuit qubits that act on each other (a multi-qubit gate links every pair it touches). */
export function interactingPairs(flat: PrimitiveOp[]): Array<[number, number]> {
  const pairs = new Map<string, [number, number]>();
  for (const op of flat) {
    if (op.gate === "M" || op.gate === "BARRIER") continue;
    const qs = [...new Set(touched(op))].sort((a, b) => a - b);
    for (let i = 0; i < qs.length; i++) for (let j = i + 1; j < qs.length; j++) pairs.set(`${qs[i]}-${qs[j]}`, [qs[i], qs[j]]);
  }
  return [...pairs.values()];
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export function neighbourSet(chip: Pick<ChipData, "connections">): Set<string> {
  const set = new Set<string>();
  for (const link of chip.connections) {
    set.add(`${link.from}-${link.to}`);
    set.add(`${link.to}-${link.from}`);
  }
  return set;
}

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** One sentence that explains the before/after numbers. */
export function describeChange(fit: ChipFit, chip: Pick<ChipData, "connections" | "name">, flat: PrimitiveOp[]): string {
  const where = new Map(fit.layout.map((row) => [row.qubit, row.start]));
  const neighbours = neighbourSet(chip);
  const apart = interactingPairs(flat).filter(([a, b]) => !neighbours.has(`${where.get(a)}-${where.get(b)}`));
  const extra = fit.after.twoQubitGates - fit.before.twoQubitGates;
  const routing = fit.routingQubits.length
    ? ` The route also passes through chip ${fit.routingQubits.length === 1 ? "qubit" : "qubits"} ${list(fit.routingQubits.map(String))}, which ${fit.routingQubits.length === 1 ? "holds" : "hold"} none of your qubits.`
    : "";

  if (fit.swaps === 0) {
    return extra > 0
      ? `Every pair of qubits that works together sits on neighbouring chip qubits, so no SWAPs were needed; the extra gates come from the chip's own gate set.`
      : `Every pair of qubits that works together sits on neighbouring chip qubits, so no SWAPs were needed and the circuit is as short as with every qubit connected.`;
  }

  const swaps = `${plural(fit.swaps, "SWAP")} ${fit.swaps === 1 ? "was" : "were"} added`;
  const cost = extra > 0 ? `, adding ${plural(extra, "two-qubit gate")}` : "";
  const others = apart.length > 1 ? ` (nor are ${plural(apart.length - 1, "other pair")})` : "";
  const reason = apart.length
    ? `q${apart[0][0]} and q${apart[0][1]} aren't neighbours on this chip${others}, so ${swaps}${cost}.`
    : `Your qubits have to move to meet on this chip, so ${swaps}${cost}.`;
  return `${reason} Each one adds more chances for error.${routing}`;
}

/** The map's facts in words, for screen readers and anyone who prefers text. */
export function mapSummary(chip: ChipData, fit: ChipFit | null): string {
  const working = chip.qubits - chip.skipped.qubits.length;
  const pairs = new Set(chip.connections.map((link) => [link.from, link.to].sort((a, b) => a - b).join("-"))).size;
  const parts = [
    `${chip.name} has ${chip.qubits} qubits and ${pairs} working connections.`,
    chip.skipped.qubits.length
      ? `${plural(chip.skipped.qubits.length, "qubit")} (${list(chip.skipped.qubits.map(String))}) ${chip.skipped.qubits.length === 1 ? "is" : "are"} left out because ${chip.skipped.qubits.length === 1 ? "its" : "their"} saved error rates are broken, so ${working} can be used.`
      : "",
  ];
  if (fit) {
    const moved = fit.layout.filter((row) => row.start !== row.end);
    parts.push(
      `Your circuit starts with ${list(fit.layout.map((row) => `q${row.qubit} on chip qubit ${row.start}`))}.`,
      moved.length ? `After routing, ${list(moved.map((row) => `q${row.qubit} ends on ${row.end}`))}.` : "No qubit moves.",
      fit.routingQubits.length ? `Chip ${fit.routingQubits.length === 1 ? "qubit" : "qubits"} ${list(fit.routingQubits.map(String))} ${fit.routingQubits.length === 1 ? "is" : "are"} used only for routing.` : "",
      fit.connections.length ? `Two-qubit gates use the connections ${list(fit.connections.map(([a, b]) => `${a}–${b}`))}.` : "The circuit has no two-qubit gates.",
    );
  }
  return parts.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ */
/* Try it in Qiskit                                                    */
/* ------------------------------------------------------------------ */

/** Python that repeats the experiment with the matching Fake… class. */
export function chipQiskitCode(chip: Pick<ChipData, "name" | "fakeClass" | "snapshotDate" | "nativeGates">, qubits: number, flat: PrimitiveOp[], shots: number, seed = 11): string {
  const imports = new Set<string>();
  const body = flat.filter((op) => op.gate !== "M" && op.gate !== "BARRIER").map((op) => qiskitLine(op, imports));
  const usesNumpy = imports.delete("numpy");
  const usesPi = body.some((line) => /\bpi\b/.test(line));

  return [
    "# Repeats the QuantumLearn Lab's Real chip experiment on your computer.",
    "# pip install qiskit qiskit-aer qiskit-ibm-runtime",
    "from qiskit import QuantumCircuit, transpile",
    ...(imports.size ? [`from qiskit.circuit.library import ${[...imports].sort().join(", ")}`] : []),
    ...(usesNumpy ? ["import numpy as np"] : []),
    ...(usesPi ? ["from numpy import pi"] : []),
    "from qiskit_aer import AerSimulator",
    `from qiskit_ibm_runtime.fake_provider import ${chip.fakeClass}`,
    "",
    `qc = QuantumCircuit(${qubits})`,
    ...body,
    "qc.measure_all()",
    "",
    `# Saved data from ${chip.name}${chip.snapshotDate ? ` (${chip.snapshotDate})` : ""}, not a live chip.`,
    `backend = ${chip.fakeClass}()`,
    `fitted = transpile(qc, backend, optimization_level=1, seed_transpiler=${seed})`,
    `connected = transpile(qc, basis_gates=${JSON.stringify(chip.nativeGates)}, optimization_level=1, seed_transpiler=${seed})`,
    "",
    "",
    "def is_gate(instruction):",
    '    return instruction.operation.name not in ("measure", "barrier")',
    "",
    "",
    "def two_qubit_gates(circuit):",
    "    return sum(1 for i in circuit.data if is_gate(i) and i.operation.num_qubits == 2)",
    "",
    "",
    'print("Depth, every qubit connected -> on the chip:", connected.depth(is_gate), "->", fitted.depth(is_gate))',
    'print("Two-qubit gates:", two_qubit_gates(connected), "->", two_qubit_gates(fitted))',
    'print("Circuit qubit -> chip qubit:", fitted.layout.initial_index_layout(filter_ancillas=True))',
    "",
    "# Run it with the chip's error rates, and without noise.",
    `noisy = AerSimulator.from_backend(backend).run(fitted, shots=${shots}).result().get_counts()`,
    `perfect = AerSimulator().run(transpile(qc, AerSimulator()), shots=${shots}).result().get_counts()`,
    "# Qiskit prints qubit 0 on the RIGHT; QuantumLearn shows it on the LEFT.",
    'print("Perfect:", dict(sorted(perfect.items())))',
    'print("Noisy:  ", dict(sorted(noisy.items())))',
    "# The Lab leaves out the chip's broken qubits, so the qubits it picks can differ a little.",
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Numbers                                                             */
/* ------------------------------------------------------------------ */

export function formatPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "unknown";
  const percent = value * 100;
  return `${percent < 0.01 && percent > 0 ? "<0.01" : percent.toFixed(percent >= 10 ? 1 : digits)}%`;
}

export function formatMicroseconds(value: number | null | undefined): string {
  return value === null || value === undefined ? "unknown" : `${value >= 100 ? Math.round(value) : value.toFixed(1)} µs`;
}

/** "27 May 2024" from "2024-05-27". */
export function formatSnapshotDate(date: string | null): string | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${day} ${months[month - 1]} ${year}`;
}
