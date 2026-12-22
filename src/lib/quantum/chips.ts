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
