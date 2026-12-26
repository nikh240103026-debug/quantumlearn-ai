import type {
  ClassicalCondition,
  CircuitDocument,
  CircuitGate,
  CircuitIR,
  CustomGateDefinition,
  GateParam,
  NoiseModel,
  PrimitiveOp,
} from "./types";

import {
  GATE_INFO,
  IDENTITY2,
  IDENTITY4,
  invertOperation,
  isKnownGate,
  isPrimitiveGate,
  type PrimitiveGate,
} from "./gates";

import { resolveParam } from "./expr";

export const MAX_QUBITS = 12;
export const MAX_COLUMNS = 200;
export const MAX_FLAT_OPERATIONS = 5000;

export function createGateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `gate-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function cloneCircuit(circuit: CircuitGate[]): CircuitGate[] {
  return circuit.map((gate) => ({
    ...gate,
    controls: gate.controls ? [...gate.controls] : undefined,
    params: gate.params ? [...gate.params] : undefined,
    condition: gate.condition ? { ...gate.condition } : undefined,
  }));
}

/* ------------------------------------------------------------------ */
/* Normalisation of legacy (v1) operations                             */
/* ------------------------------------------------------------------ */

/**
 * v1 used gate "CNOT"/"CZ" + controlQubit and "SWAP" + controlQubit
 * (partner). v2 uses X/Z + controls[] and SWAP + target2.
 */
export function normalizeGate(op: CircuitGate): CircuitGate {
  const next: CircuitGate = { ...op };

  if (next.gate === "CNOT" || next.gate === "CZ") {
    next.gate = next.gate === "CNOT" ? "X" : "Z";

    if (next.controlQubit !== undefined && !next.controls?.length) {
      next.controls = [next.controlQubit];
    }
  } else if (next.gate === "SWAP") {
    if (next.controlQubit !== undefined && next.target2 === undefined) {
      next.target2 = next.controlQubit;
    }
  } else if (next.controlQubit !== undefined && !next.controls?.length) {
    next.controls = [next.controlQubit];
  }

  delete next.controlQubit;

  if (next.controls && next.controls.length === 0) {
    delete next.controls;
  }

  return next;
}

export function normalizeCircuit(circuit: CircuitGate[]): CircuitGate[] {
  return circuit.map(normalizeGate);
}

/* ------------------------------------------------------------------ */
/* Qubits touched by an operation                                      */
/* ------------------------------------------------------------------ */

export function blockSize(
  op: CircuitGate,
  blocks: CustomGateDefinition[] = [],
): number {
  if (op.gate !== "BLOCK") return 1;
  return blocks.find((block) => block.id === op.blockId)?.size ?? 1;
}

/** Target qubits (not controls), top to bottom as stored. */
export function targetQubits(
  op: CircuitGate,
  blocks: CustomGateDefinition[] = [],
): number[] {
  if (op.gate === "BLOCK") {
    const size = blockSize(op, blocks);
    return Array.from({ length: size }, (_, index) => op.qubit + index);
  }

  if (op.gate === "SWAP" && op.target2 === undefined && op.controlQubit !== undefined) {
    return [op.qubit, op.controlQubit];
  }

  if (GATE_INFO[op.gate as PrimitiveGate]?.targets === 2 && op.target2 !== undefined) {
    return [op.qubit, op.target2];
  }

  return [op.qubit];
}

export function controlQubits(op: CircuitGate): number[] {
  if (op.controls?.length) return op.controls;

  if (
    op.controlQubit !== undefined &&
    op.gate !== "SWAP"
  ) {
    return [op.controlQubit];
  }

  return [];
}

/** Open controls (gate acts when these qubits are |0⟩). */
export function openControlQubits(op: CircuitGate): number[] {
  return op.negControls ?? [];
}

export function getOccupiedQubits(
  op: CircuitGate,
  blocks: CustomGateDefinition[] = [],
): number[] {
  return [...controlQubits(op), ...openControlQubits(op), ...targetQubits(op, blocks)];
}

/* ------------------------------------------------------------------ */
/* Classical conditions                                                */
/* ------------------------------------------------------------------ */

/** Classical bits a condition reads (first = most significant). */
export function conditionBits(condition: ClassicalCondition): number[] {
  return condition.qubits ?? [condition.qubit];
}

/** Does the classical register (one bit per qubit) satisfy the condition? */
export function conditionMet(condition: ClassicalCondition, bits: ArrayLike<number>): boolean {
  const list = conditionBits(condition);
  let value = 0;
  for (const q of list) value = value * 2 + (bits[q] ? 1 : 0);
  return value === condition.value;
}

export function describeCondition(condition: ClassicalCondition): string {
  const list = conditionBits(condition);
  if (list.length === 1) return `c${list[0]}=${condition.value}`;
  return `c[${list.join(",")}]=${condition.value.toString(2).padStart(list.length, "0")}`;
}

/** Vertical span [min, max] the operation draws over. */
export function operationSpan(
  op: CircuitGate,
  blocks: CustomGateDefinition[] = [],
): [number, number] {
  const qubits = getOccupiedQubits(op, blocks);
  return [Math.min(...qubits), Math.max(...qubits)];
}

export function isTwoQubitGate(gate: CircuitGate): boolean {
  return getOccupiedQubits(gate).length >= 2;
}

export function getOperationAt(
  circuit: CircuitGate[],
  qubit: number,
  column: number,
  blocks: CustomGateDefinition[] = [],
): CircuitGate | undefined {
  return circuit.find(
    (op) =>
      op.column === column &&
      getOccupiedQubits(op, blocks).includes(qubit),
  );
}

export function getOperationById(
  circuit: CircuitGate[],
  id: string,
): CircuitGate | undefined {
  return circuit.find((op) => op.id === id);
}

export function removeGateById(
  circuit: CircuitGate[],
  id: string,
): CircuitGate[] {
  return circuit.filter((op) => op.id !== id);
}

/** Move an operation so its first target lands on (qubit, column), keeping its shape. */
export function shiftOperation(
  op: CircuitGate,
  targetQubit: number,
  targetColumn: number,
): CircuitGate {
  const delta = targetQubit - op.qubit;

  return {
    ...op,
    qubit: targetQubit,
    column: targetColumn,
    controls: op.controls?.map((q) => q + delta),
    negControls: op.negControls?.map((q) => q + delta),
    target2: op.target2 === undefined ? undefined : op.target2 + delta,
  };
}

export function moveGate(
  circuit: CircuitGate[],
  gateId: string,
  targetQubit: number,
  targetColumn: number,
): CircuitGate[] {
  const source = getOperationById(circuit, gateId);

  if (!source) return circuit;

  return [
    ...circuit.filter((op) => op.id !== gateId),
    shiftOperation(normalizeGate(source), targetQubit, targetColumn),
  ];
}

/* ------------------------------------------------------------------ */
/* Built-in blocks                                                     */
/* ------------------------------------------------------------------ */

function op(
  gate: PrimitiveGate,
  qubit: number,
  column: number,
  extra: Partial<CircuitGate> = {},
): CircuitGate {
  return { id: `b${column}-${qubit}-${gate}`, gate, qubit, column, ...extra };
}

/** QFT on n qubits, qubit 0 = most significant (textbook order, with final swaps). */
export function qftOps(size: number): CircuitGate[] {
  const ops: CircuitGate[] = [];
  let column = 0;

  for (let target = 0; target < size; target++) {
    ops.push(op("H", target, column++));

    for (let control = target + 1; control < size; control++) {
      const k = control - target + 1;
      ops.push(
        op("P", target, column++, {
          controls: [control],
          params: [`pi/${2 ** (k - 1)}`],
          id: `qft-cp-${control}-${target}`,
        }),
      );
    }
  }

  for (let q = 0; q < Math.floor(size / 2); q++) {
    ops.push(op("SWAP", q, column++, { target2: size - 1 - q, id: `qft-swap-${q}` }));
  }

  return ops;
}

/** Grover diffusion operator 2|s⟩⟨s| − I on n qubits. */
export function groverDiffuserOps(size: number): CircuitGate[] {
  const ops: CircuitGate[] = [];
  let column = 0;

  for (let q = 0; q < size; q++) ops.push(op("H", q, column));
  column++;
  for (let q = 0; q < size; q++) ops.push(op("X", q, column));
  column++;

  if (size === 1) {
    ops.push(op("Z", 0, column++));
  } else {
    ops.push(
      op("Z", size - 1, column++, {
        controls: Array.from({ length: size - 1 }, (_, i) => i),
        id: "diffuser-mcz",
      }),
    );
  }

  for (let q = 0; q < size; q++) ops.push(op("X", q, column));
  column++;
  for (let q = 0; q < size; q++) ops.push(op("H", q, column));

  return ops.map((item, index) => ({ ...item, id: `${item.id}-${index}` }));
}

/** Phase oracle: |x⟩ → −|x⟩ for each marked bitstring (qubit 0 = leftmost bit). */
export function phaseOracleOps(size: number, marked: string[]): CircuitGate[] {
  const ops: CircuitGate[] = [];
  let column = 0;

  for (const raw of marked) {
    const bits = raw.trim();

    if (bits.length !== size || /[^01]/.test(bits)) continue;

    const zeros = [...bits].flatMap((bit, q) => (bit === "0" ? [q] : []));

    for (const q of zeros) ops.push(op("X", q, column));
    if (zeros.length) column++;

    if (size === 1) {
      ops.push(op("Z", 0, column++));
    } else {
      ops.push(
        op("Z", size - 1, column++, {
          controls: Array.from({ length: size - 1 }, (_, i) => i),
        }),
      );
    }

    for (const q of zeros) ops.push(op("X", q, column));
    if (zeros.length) column++;
  }

  return ops.map((item, index) => ({ ...item, id: `oracle-${index}` }));
}

export function builtinBlock(
  kind: NonNullable<CustomGateDefinition["builtin"]>,
  size: number,
  marked: string[] = [],
): CustomGateDefinition {
  if (kind === "qft") {
    return {
      id: `qft-${size}`,
      name: `QFT${size}`,
      size,
      ops: qftOps(size),
      builtin: "qft",
      description: `Quantum Fourier transform on ${size} qubits. Place it with "inverse" for QFT†.`,
    };
  }

  if (kind === "grover-diffuser") {
    return {
      id: `diffuser-${size}`,
      name: `Diffuser${size}`,
      size,
      ops: groverDiffuserOps(size),
      builtin: "grover-diffuser",
      description: `Grover diffusion operator (inversion about the mean) on ${size} qubits.`,
    };
  }

  const key = marked.join(",");

  return {
    id: `oracle-${size}-${key}`,
    name: `Oracle(${key})`,
    size,
    ops: phaseOracleOps(size, marked),
    builtin: "phase-oracle",
    marked,
    description: `Phase oracle that flips the sign of ${marked.map((m) => `|${m}⟩`).join(", ")}.`,
  };
}

/* ------------------------------------------------------------------ */
/* Flattening: blocks → primitives, symbolic params → numbers          */
/* ------------------------------------------------------------------ */

export class CircuitBuildError extends Error {
  constructor(
    message: string,
    public gateId?: string,
  ) {
    super(message);
  }
}

function sortOps(ops: CircuitGate[]): CircuitGate[] {
  return [...ops].sort(
    (a, b) => a.column - b.column || a.qubit - b.qubit,
  );
}

/**
 * Replace one block operation by the gates inside it. Every gate inherits
 * the block's controls. Gates whose wires then cross are moved to later
 * columns, in order, and the rest of the circuit shifts right to make room.
 */
export function expandBlockOperation(
  ops: CircuitGate[],
  op: CircuitGate,
  block: CustomGateDefinition,
  blocks: CustomGateDefinition[] = [],
): { ops: CircuitGate[]; added: CircuitGate[]; extraColumns: number } {
  const placed: { from: number; to: number; column: number }[] = [];

  const added = sortOps(block.ops).map((source) => {
    const shifted = shiftOperation(normalizeGate(source), source.qubit + op.qubit, source.column + op.column);
    const controls = [...(op.controls ?? []), ...(shifted.controls ?? [])];
    const negControls = [...(op.negControls ?? []), ...(shifted.negControls ?? [])];
    const gate: CircuitGate = {
      ...shifted,
      id: createGateId(),
      controls: controls.length ? controls : undefined,
      negControls: negControls.length ? negControls : undefined,
    };

    const [from, to] = operationSpan(gate, blocks);
    for (const other of placed) {
      if (other.from <= to && from <= other.to) gate.column = Math.max(gate.column, other.column + 1);
    }
    placed.push({ from, to, column: gate.column });
    return gate;
  });

  const extraColumns = Math.max(op.column, ...added.map((gate) => gate.column)) - op.column;
  const rest = ops
    .filter((other) => other.id !== op.id)
    .map((other) => (other.column > op.column ? { ...other, column: other.column + extraColumns } : other));

  return { ops: [...rest, ...added], added, extraColumns };
}

/**
 * Expand blocks recursively and resolve every parameter. The result is
 * in execution order and each op gets its own sequential column, which
 * is exactly what the Python engine expects.
 */
export function flattenCircuit(
  circuit: CircuitGate[],
  blocks: CustomGateDefinition[] = [],
  symbols: Record<string, number> = {},
): PrimitiveOp[] {
  const out: PrimitiveOp[] = [];

  function emit(
    raw: CircuitGate,
    offset: number,
    extraControls: number[],
    inverse: boolean,
    depth: number,
    rootId: string,
  ) {
    const source = normalizeGate(raw);

    if (depth > 8) {
      throw new CircuitBuildError("Blocks are nested too deeply (or reference themselves).", rootId);
    }

    if (source.gate === "BLOCK") {
      const block = blocks.find((item) => item.id === source.blockId);

      if (!block) {
        throw new CircuitBuildError("This block's definition is missing.", rootId);
      }

      const innerInverse = inverse !== Boolean(source.inverse);
      const ordered = sortOps(block.ops);
      const sequence = innerInverse ? [...ordered].reverse() : ordered;
      const controls = [
        ...extraControls,
        ...(source.controls ?? []).map((q) => q + offset),
      ];

      for (const inner of sequence) {
        emit(
          inner,
          offset + source.qubit,
          controls,
          innerInverse,
          depth + 1,
          rootId,
        );
      }

      return;
    }

    if (!isPrimitiveGate(source.gate)) {
      throw new CircuitBuildError(`Unknown gate "${source.gate}".`, rootId);
    }

    if (source.gate === "BARRIER") return;

    let current = source;

    if (inverse) {
      if (current.gate === "M" || current.gate === "RESET") {
        throw new CircuitBuildError("A block containing measurements or resets cannot be inverted.", rootId);
      }

      current = invertOperation(current);
    }

    if (
      extraControls.length &&
      (current.gate === "M" || current.gate === "RESET")
    ) {
      throw new CircuitBuildError("A block containing measurements or resets cannot be controlled.", rootId);
    }

    if (current.condition && depth > 0) {
      throw new CircuitBuildError("Classical conditions are not allowed inside blocks.", rootId);
    }

    const info = GATE_INFO[current.gate as PrimitiveGate];
    let params: number[] | undefined;

    if (info.params.length) {
      const rawParams = current.params ?? info.defaultParams ?? [];

      if (rawParams.length < info.params.length) {
        throw new CircuitBuildError(`${info.title} needs ${info.params.length} angle(s).`, rootId);
      }

      try {
        params = rawParams
          .slice(0, info.params.length)
          .map((param: GateParam) => resolveParam(param, symbols));
      } catch (error) {
        throw new CircuitBuildError(
          `${info.label}: ${error instanceof Error ? error.message : "invalid angle"}`,
          rootId,
        );
      }
    }

    const open = (current.negControls ?? []).map((q) => q + offset);
    const controls = [
      ...extraControls,
      ...(current.controls ?? []).map((q) => q + offset),
      ...open,
    ];
    const condition = current.condition
      ? current.condition.qubits
        ? { qubits: [...current.condition.qubits], value: current.condition.value }
        : { qubit: current.condition.qubit, value: current.condition.value }
      : undefined;

    const push = (op: Omit<PrimitiveOp, "id" | "column">, suffix = "") => {
      out.push({ ...op, id: `${depth === 0 ? current.id : `${rootId}:${out.length}`}${suffix}`, column: out.length });
      if (out.length > MAX_FLAT_OPERATIONS) {
        throw new CircuitBuildError(`The expanded circuit has more than ${MAX_FLAT_OPERATIONS} operations.`);
      }
    };

    // Open controls: X before and after turns "|0⟩ controls" into ordinary ones.
    // The pair cancels when the gate doesn't fire, so it needs no condition.
    open.forEach((q, i) => push({ gate: "X", qubit: q }, `:open-pre${i}`));

    const target = current.qubit + offset;

    if (current.gate === "M" && current.basis) {
      // Rotate the measured basis onto Z, measure, rotate back.
      const pre: PrimitiveOp["gate"][] = current.basis === "X" ? ["H"] : ["SDG", "H"];
      const post: PrimitiveOp["gate"][] = current.basis === "X" ? ["H"] : ["H", "S"];
      pre.forEach((gate, i) => push({ gate, qubit: target, ...(condition ? { condition } : {}) }, `:basis-pre${i}`));
      push({ gate: "M", qubit: target, ...(condition ? { condition } : {}) });
      post.forEach((gate, i) => push({ gate, qubit: target, ...(condition ? { condition } : {}) }, `:basis-post${i}`));
    } else if (current.gate === "GPHASE" && controls.length) {
      // A controlled global phase is a phase gate on (the last) control.
      const rest = controls.slice(0, -1);
      push({
        gate: "P",
        qubit: controls[controls.length - 1],
        params,
        ...(rest.length ? { controls: rest } : {}),
        ...(condition ? { condition } : {}),
      });
    } else {
      const primitive: Omit<PrimitiveOp, "id" | "column"> = {
        gate: current.gate as PrimitiveOp["gate"],
        qubit: target,
      };

      if (controls.length) primitive.controls = controls;
      if (current.target2 !== undefined) primitive.target2 = current.target2 + offset;
      if (params) primitive.params = params;
      if (current.gate === "MATRIX" || current.gate === "MATRIX2") {
        primitive.matrix = (current.matrix ?? (current.gate === "MATRIX" ? IDENTITY2 : IDENTITY4)).map(([re, im]) => [re, im] as [number, number]);
      }
      if (condition) primitive.condition = condition;

      push(primitive);
    }

    open.forEach((q, i) => push({ gate: "X", qubit: q }, `:open-post${i}`));
  }

  for (const item of sortOps(circuit)) {
    emit(item, 0, [], false, 0, item.id);
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* Metrics                                                             */
/* ------------------------------------------------------------------ */

export type CircuitMetrics = {
  operations: number;
  depth: number;
  singleQubit: number;
  multiQubit: number;
  cnotCount: number;
  tCount: number;
  measurements: number;
  parameterised: number;
};

/** Metrics on the flattened circuit (what actually runs). */
export function circuitMetrics(qubits: number, flat: PrimitiveOp[]): CircuitMetrics {
  const layer = new Array<number>(qubits).fill(0);
  const metrics: CircuitMetrics = {
    operations: 0,
    depth: 0,
    singleQubit: 0,
    multiQubit: 0,
    cnotCount: 0,
    tCount: 0,
    measurements: 0,
    parameterised: 0,
  };

  for (const item of flat) {
    if (item.gate === "BARRIER" || item.gate === "I") continue;

    const touched = [
      ...(item.controls ?? []),
      item.qubit,
      ...(item.target2 !== undefined ? [item.target2] : []),
    ].filter((q) => q >= 0 && q < qubits);

    const level = Math.max(...touched.map((q) => layer[q])) + 1;
    touched.forEach((q) => (layer[q] = level));

    metrics.operations++;

    if (touched.length > 1) metrics.multiQubit++;
    else metrics.singleQubit++;

    if (item.gate === "X" && item.controls?.length === 1) metrics.cnotCount++;
    if ((item.gate === "T" || item.gate === "TDG") && !item.controls?.length) metrics.tCount++;
    if (item.gate === "M") metrics.measurements++;
    if (item.params?.length) metrics.parameterised++;
  }

  metrics.depth = Math.max(0, ...layer);

  return metrics;
}

export function hasDynamicOps(flat: PrimitiveOp[]): boolean {
  return flat.some(
    (item) => item.gate === "M" || item.gate === "RESET" || item.condition,
  );
}

/* ------------------------------------------------------------------ */
/* Documents: save files, share links, templates                       */
/* ------------------------------------------------------------------ */

export const DEFAULT_NOISE: NoiseModel = {
  depolarizing1q: 0.001,
  depolarizing2q: 0.01,
  amplitudeDamping: 0,
  phaseDamping: 0,
  readout: 0.01,
};

export function createDocument(
  qubits = 2,
  ops: CircuitGate[] = [],
  extra: Partial<CircuitDocument> = {},
): CircuitDocument {
  const lastColumn = ops.reduce((max, item) => Math.max(max, item.column), -1);

  return {
    version: 2,
    qubits,
    columns: Math.max(8, lastColumn + 3),
    ops: normalizeCircuit(ops),
    blocks: [],
    params: {},
    noise: null,
    ...extra,
  };
}

function finiteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function sanitizeOp(raw: unknown, qubits: number): CircuitGate | null {
  if (!raw || typeof raw !== "object") return null;

  const value = raw as Record<string, unknown>;

  if (!isKnownGate(value.gate)) return null;
  if (!Number.isInteger(value.qubit) || !Number.isInteger(value.column)) return null;

  const gate: CircuitGate = {
    id: typeof value.id === "string" && value.id ? value.id.slice(0, 80) : createGateId(),
    gate: value.gate,
    qubit: value.qubit as number,
    column: value.column as number,
  };

  if (Number.isInteger(value.controlQubit)) gate.controlQubit = value.controlQubit as number;
  if (Array.isArray(value.controls)) {
    gate.controls = value.controls.filter((q): q is number => Number.isInteger(q)).slice(0, qubits);
  }
  if (Number.isInteger(value.target2)) gate.target2 = value.target2 as number;
  if (Array.isArray(value.params)) {
    gate.params = value.params
      .filter((p): p is GateParam => (typeof p === "number" && Number.isFinite(p)) || (typeof p === "string" && p.length <= 80))
      .slice(0, 3);
  }
  if (value.condition && typeof value.condition === "object") {
    const condition = value.condition as Record<string, unknown>;
    if (Number.isInteger(condition.qubit) && (condition.value === 0 || condition.value === 1)) {
      gate.condition = { qubit: condition.qubit as number, value: condition.value };
    } else if (
      Array.isArray(condition.qubits) &&
      condition.qubits.length >= 1 &&
      condition.qubits.length <= MAX_QUBITS &&
      condition.qubits.every((q) => Number.isInteger(q)) &&
      Number.isInteger(condition.value) &&
      (condition.value as number) >= 0 &&
      (condition.value as number) < 2 ** condition.qubits.length
    ) {
      gate.condition = { qubits: condition.qubits as number[], value: condition.value as number };
    }
  }
  if (Array.isArray(value.negControls)) {
    gate.negControls = value.negControls.filter((q): q is number => Number.isInteger(q)).slice(0, qubits);
  }
  if (value.basis === "X" || value.basis === "Y") gate.basis = value.basis;
  if (Array.isArray(value.matrix) && (value.matrix.length === 4 || value.matrix.length === 16)) {
    const entries = value.matrix.map((entry) =>
      Array.isArray(entry) && entry.length === 2 && entry.every((n) => typeof n === "number" && Number.isFinite(n))
        ? ([entry[0], entry[1]] as [number, number])
        : null,
    );
    if (entries.every((entry) => entry !== null)) gate.matrix = entries as Array<[number, number]>;
  }
  if (typeof value.blockId === "string") gate.blockId = value.blockId.slice(0, 120);
  if (value.inverse === true) gate.inverse = true;

  return normalizeGate(gate);
}

function sanitizeNoise(raw: unknown): NoiseModel | null {
  if (!raw || typeof raw !== "object") return null;

  const value = raw as Record<string, unknown>;
  const keys: Array<keyof NoiseModel> = [
    "depolarizing1q",
    "depolarizing2q",
    "amplitudeDamping",
    "phaseDamping",
    "readout",
  ];

  const noise = { ...DEFAULT_NOISE };

  for (const key of keys) {
    if (finiteInRange(value[key], 0, 1)) noise[key] = value[key] as number;
  }

  return noise;
}

/**
 * Parse an untrusted saved file / share link / v1 export into a valid
 * document. Throws with a readable message when it can't.
 */
export function parseDocument(input: unknown): CircuitDocument {
  if (!input || typeof input !== "object") {
    throw new Error("This file is not a QuantumLearn circuit.");
  }

  const value = input as Record<string, unknown>;
  const qubits = Number(value.qubits);

  if (!Number.isInteger(qubits) || qubits < 1 || qubits > MAX_QUBITS) {
    throw new Error(`Circuits must have between 1 and ${MAX_QUBITS} qubits.`);
  }

  const rawOps = Array.isArray(value.ops)
    ? value.ops
    : Array.isArray(value.circuit)
      ? value.circuit
      : [];

  const ops = rawOps
    .slice(0, 2000)
    .map((item) => sanitizeOp(item, qubits))
    .filter((item): item is CircuitGate => item !== null);

  const blocks: CustomGateDefinition[] = Array.isArray(value.blocks)
    ? value.blocks.slice(0, 50).flatMap((raw): CustomGateDefinition[] => {
        if (!raw || typeof raw !== "object") return [];
        const block = raw as Record<string, unknown>;
        const size = Number(block.size);
        if (typeof block.id !== "string" || !Number.isInteger(size) || size < 1 || size > MAX_QUBITS) return [];

        const builtin = block.builtin;
        if (builtin === "qft" || builtin === "grover-diffuser") {
          return [{ ...builtinBlock(builtin, size), id: block.id }];
        }
        if (builtin === "phase-oracle") {
          const marked = Array.isArray(block.marked) ? block.marked.filter((m): m is string => typeof m === "string") : [];
          return [{ ...builtinBlock("phase-oracle", size, marked), id: block.id }];
        }

        const inner = Array.isArray(block.ops)
          ? block.ops.slice(0, 500).map((item) => sanitizeOp(item, size)).filter((item): item is CircuitGate => item !== null)
          : [];

        return [{
          id: block.id.slice(0, 120),
          name: typeof block.name === "string" ? block.name.slice(0, 24) : "Block",
          size,
          ops: inner,
          description: typeof block.description === "string" ? block.description.slice(0, 300) : undefined,
        }];
      })
    : [];

  const params: Record<string, number> = {};

  if (value.params && typeof value.params === "object") {
    for (const [key, raw] of Object.entries(value.params as Record<string, unknown>).slice(0, 64)) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && typeof raw === "number" && Number.isFinite(raw)) {
        params[key] = raw;
      }
    }
  }

  const lastColumn = ops.reduce((max, item) => Math.max(max, item.column), -1);
  const columns = Math.min(
    MAX_COLUMNS,
    Math.max(8, Number.isInteger(value.columns) ? (value.columns as number) : 0, lastColumn + 2),
  );

  return {
    version: 2,
    name: typeof value.name === "string" ? value.name.slice(0, 120) : undefined,
    qubits,
    columns,
    ops: ops.filter((item) => item.column >= 0 && item.column < columns),
    blocks,
    params,
    noise: value.noise ? sanitizeNoise(value.noise) : null,
    observable: typeof value.observable === "string" ? value.observable.slice(0, 2000) : undefined,
  };
}

export function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): string {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Compact share-link payload (ids dropped, builtin blocks stored by kind). */
export function encodeShareLink(doc: CircuitDocument): string {
  const compact = {
    v: 2,
    n: doc.name,
    q: doc.qubits,
    c: doc.columns,
    o: doc.ops.map(({ id: _id, ...rest }) => rest),
    b: doc.blocks.map((block) =>
      block.builtin
        ? { id: block.id, size: block.size, builtin: block.builtin, marked: block.marked }
        : { ...block, ops: block.ops.map(({ id: _id, ...rest }) => rest) },
    ),
    p: doc.params,
    z: doc.noise ?? undefined,
    h: doc.observable,
  };

  return toBase64Url(JSON.stringify(compact));
}

export function decodeShareLink(encoded: string): CircuitDocument {
  const raw = JSON.parse(fromBase64Url(encoded)) as Record<string, unknown>;

  return parseDocument({
    name: raw.n,
    qubits: raw.q,
    columns: raw.c,
    ops: raw.o,
    blocks: raw.b,
    params: raw.p,
    noise: raw.z,
    observable: raw.h,
  });
}

/* ------------------------------------------------------------------ */
/* Intermediate representation (kept for v1 callers)                   */
/* ------------------------------------------------------------------ */

export function circuitToIR(qubits: number, circuit: CircuitGate[]): CircuitIR {
  const normalized = normalizeCircuit(circuit);
  const columns = [...new Set(normalized.map((item) => item.column))].sort((a, b) => a - b);

  return {
    version: 1,
    qubits,
    moments: columns.map((column) => ({
      column,
      operations: normalized
        .filter((item) => item.column === column)
        .map((item) => ({
          id: item.id,
          gate: item.gate,
          targets: targetQubits(item),
          ...(item.controls?.length ? { controls: item.controls } : {}),
        })),
    })),
  };
}
