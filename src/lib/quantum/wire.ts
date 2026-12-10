/**
 * Validation of the v2 wire format (see quantum-api/CIRCUIT_FORMAT.md)
 * for untrusted request bodies. Shared by the execute API route and tests.
 */

import type { NoiseModel, PrimitiveOp } from "./types";
import { GATE_INFO, isPrimitiveGate, unitarityError, type PrimitiveGate } from "./gates";
import { MAX_FLAT_OPERATIONS, MAX_QUBITS } from "./circuit";

export type WireValidation =
  | { ok: true; circuit: PrimitiveOp[]; noise: NoiseModel | null }
  | { ok: false; error: string };

const isIndex = (value: unknown, qubits: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < qubits;

export function validateWireCircuit(
  rawCircuit: unknown,
  qubits: number,
  rawNoise: unknown,
): WireValidation {
  if (!Number.isInteger(qubits) || qubits < 1 || qubits > MAX_QUBITS) {
    return { ok: false, error: `Qubit count must be between 1 and ${MAX_QUBITS}.` };
  }

  if (!Array.isArray(rawCircuit)) return { ok: false, error: "Circuit must be an array." };

  if (rawCircuit.length > MAX_FLAT_OPERATIONS) {
    return { ok: false, error: `Circuit contains too many operations. Maximum allowed is ${MAX_FLAT_OPERATIONS}.` };
  }

  const circuit: PrimitiveOp[] = [];
  const cells = new Set<string>();

  for (let index = 0; index < rawCircuit.length; index++) {
    const raw = rawCircuit[index];
    const label = `Circuit operation ${index + 1}`;

    if (!raw || typeof raw !== "object") return { ok: false, error: `${label} is invalid.` };

    const value = raw as Record<string, unknown>;
    let gate = value.gate;
    let controls: unknown = value.controls;
    let target2: unknown = value.target2;

    // Legacy v1 names.
    if (gate === "CNOT" || gate === "CZ") {
      gate = gate === "CNOT" ? "X" : "Z";
      if (controls === undefined && value.controlQubit !== undefined) controls = [value.controlQubit];
    } else if (gate === "SWAP" && target2 === undefined && value.controlQubit !== undefined) {
      target2 = value.controlQubit;
    }

    if (!isPrimitiveGate(gate)) return { ok: false, error: `${label} uses an unsupported gate.` };
    if (typeof value.id !== "string" || value.id.length > 200) return { ok: false, error: `${label} has an invalid id.` };
    if (!isIndex(value.qubit, qubits)) return { ok: false, error: `${label} has an invalid target qubit.` };
    if (typeof value.column !== "number" || !Number.isInteger(value.column) || value.column < 0 || value.column > 100000) {
      return { ok: false, error: `${label} has an invalid column.` };
    }

    const info = GATE_INFO[gate as PrimitiveGate];
    const op: PrimitiveOp = { id: value.id, gate: gate as PrimitiveOp["gate"], qubit: value.qubit, column: value.column };
    const touched = [value.qubit];

    if (controls !== undefined) {
      if (!Array.isArray(controls) || controls.length > qubits || !controls.every((q) => isIndex(q, qubits))) {
        return { ok: false, error: `${label} has invalid control qubits.` };
      }
      if (controls.length) {
        if (!info.unitary) return { ok: false, error: `${label}: ${info.title} cannot be controlled.` };
        op.controls = controls as number[];
        touched.push(...(controls as number[]));
      }
    }

    if (info.targets === 2) {
      if (!isIndex(target2, qubits)) return { ok: false, error: `${label} needs a valid second target qubit.` };
      op.target2 = target2;
      touched.push(target2);
    } else if (target2 !== undefined) {
      return { ok: false, error: `${label}: ${info.title} has only one target.` };
    }

    if (new Set(touched).size !== touched.length) {
      return { ok: false, error: `${label} uses the same qubit twice.` };
    }

    if (info.params.length) {
      const params = value.params;
      if (
        !Array.isArray(params) ||
        params.length !== info.params.length ||
        !params.every((p) => typeof p === "number" && Number.isFinite(p) && Math.abs(p) < 1e6)
      ) {
        return { ok: false, error: `${label}: ${info.title} needs ${info.params.length} numeric angle(s).` };
      }
      op.params = params as number[];
    }

    if (gate === "MATRIX" || gate === "MATRIX2") {
      const size = gate === "MATRIX" ? 4 : 16;
      const matrix = value.matrix;
      if (
        !Array.isArray(matrix) ||
        matrix.length !== size ||
        !matrix.every((e) => Array.isArray(e) && e.length === 2 && e.every((n) => typeof n === "number" && Number.isFinite(n)))
      ) {
        return { ok: false, error: `${label}: the custom gate needs a ${gate === "MATRIX" ? "2×2" : "4×4"} matrix.` };
      }
      const entries = (matrix as Array<[number, number]>).map(([re, im]) => [re, im] as [number, number]);
      if (!(unitarityError(entries) < 1e-6)) return { ok: false, error: `${label}: the custom matrix is not unitary.` };
      op.matrix = entries;
    } else if (value.matrix !== undefined) {
      return { ok: false, error: `${label}: only custom matrix gates can carry a matrix.` };
    }

    if (value.condition !== undefined && value.condition !== null) {
      const condition = value.condition as Record<string, unknown>;
      if (condition.qubits !== undefined) {
        const bits = condition.qubits;
        if (
          !Array.isArray(bits) ||
          bits.length < 1 ||
          bits.length > qubits ||
          !bits.every((q) => isIndex(q, qubits)) ||
          new Set(bits).size !== bits.length ||
          typeof condition.value !== "number" ||
          !Number.isInteger(condition.value) ||
          condition.value < 0 ||
          condition.value >= 2 ** bits.length
        ) {
          return { ok: false, error: `${label} has an invalid classical condition.` };
        }
        op.condition = { qubits: bits as number[], value: condition.value };
      } else {
        if (!isIndex(condition.qubit, qubits) || (condition.value !== 0 && condition.value !== 1)) {
          return { ok: false, error: `${label} has an invalid classical condition.` };
        }
        op.condition = { qubit: condition.qubit, value: condition.value };
      }
    }

    if (gate !== "BARRIER") {
      for (const q of touched) {
        const cell = `${q}:${op.column}`;
        if (cells.has(cell)) return { ok: false, error: `${label} overlaps another gate in column ${op.column + 1}.` };
        cells.add(cell);
      }
    }

    circuit.push(op);
  }

  let noise: NoiseModel | null = null;

  if (rawNoise !== undefined && rawNoise !== null) {
    if (typeof rawNoise !== "object") return { ok: false, error: "Invalid noise model." };
    const value = rawNoise as Record<string, unknown>;
    const keys: Array<keyof NoiseModel> = ["depolarizing1q", "depolarizing2q", "amplitudeDamping", "phaseDamping", "readout"];
    const parsed = {} as NoiseModel;
    for (const key of keys) {
      const v = value[key] ?? 0;
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
        return { ok: false, error: `Noise parameter ${key} must be between 0 and 1.` };
      }
      parsed[key] = v;
    }
    noise = parsed;
  }

  return { ok: true, circuit, noise };
}
