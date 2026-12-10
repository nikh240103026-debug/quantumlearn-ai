import type { CircuitGate, CustomGateDefinition } from "./types";
import { GATE_INFO, displayName, isPrimitiveGate, unitarityError, type PrimitiveGate } from "./gates";
import { CircuitBuildError, conditionBits, flattenCircuit, normalizeGate, openControlQubits, operationSpan, targetQubits, controlQubits } from "./circuit";
import { expressionSymbols } from "./expr";

export type CircuitValidationIssue = {
  severity: "error" | "warning";
  message: string;
  column?: number;
  qubit?: number;
  gateId?: string;
};

export type CircuitValidationResult = {
  valid: boolean;
  errors: CircuitValidationIssue[];
  warnings: CircuitValidationIssue[];
};

export function validateCircuit(
  qubits: number,
  columns: number,
  circuit: CircuitGate[],
  blocks: CustomGateDefinition[] = [],
  symbols: Record<string, number> = {},
): CircuitValidationResult {
  const errors: CircuitValidationIssue[] = [];
  const warnings: CircuitValidationIssue[] = [];
  const spans = new Map<number, Array<{ id: string; from: number; to: number; name: string }>>();
  const measuredAt = new Map<number, number>();

  const ops = circuit.map(normalizeGate);

  for (const op of ops) {
    if (op.gate === "M") {
      const first = measuredAt.get(op.qubit);
      if (first === undefined || op.column < first) measuredAt.set(op.qubit, op.column);
    }
  }

  for (const op of ops) {
    const name = op.gate === "BLOCK"
      ? blocks.find((block) => block.id === op.blockId)?.name ?? "Block"
      : displayName(op);
    const at = { column: op.column, qubit: op.qubit, gateId: op.id };

    if (op.column < 0 || op.column >= columns) {
      errors.push({ severity: "error", message: `${name} is outside the circuit columns.`, ...at });
      continue;
    }

    if (op.gate === "BLOCK" && !blocks.some((block) => block.id === op.blockId)) {
      errors.push({ severity: "error", message: `${name}: the block definition is missing.`, ...at });
      continue;
    }

    if (op.gate !== "BLOCK" && !isPrimitiveGate(op.gate)) {
      errors.push({ severity: "error", message: `Unknown gate "${op.gate}".`, ...at });
      continue;
    }

    const targets = targetQubits(op, blocks);
    const controls = [...controlQubits(op), ...openControlQubits(op)];
    const all = [...controls, ...targets];

    if (all.some((q) => !Number.isInteger(q) || q < 0 || q >= qubits)) {
      errors.push({ severity: "error", message: `${name} at column ${op.column + 1} uses a qubit outside q0–q${qubits - 1}.`, ...at });
      continue;
    }

    if (new Set(all).size !== all.length) {
      errors.push({ severity: "error", message: `${name} at column ${op.column + 1} uses the same qubit twice.`, ...at });
      continue;
    }

    if (op.gate !== "BLOCK" && GATE_INFO[op.gate as PrimitiveGate].targets === 2 && op.target2 === undefined) {
      errors.push({ severity: "error", message: `${name} needs a second target qubit.`, ...at });
      continue;
    }

    if ((op.gate === "M" || op.gate === "RESET" || op.gate === "BARRIER") && controls.length) {
      errors.push({ severity: "error", message: `${GATE_INFO[op.gate].title} cannot be controlled.`, ...at });
      continue;
    }

    if (op.gate === "MATRIX" || op.gate === "MATRIX2") {
      const size = op.gate === "MATRIX" ? 4 : 16;
      if (!op.matrix || op.matrix.length !== size) {
        errors.push({ severity: "error", message: `${name} needs a ${op.gate === "MATRIX" ? "2×2" : "4×4"} matrix. Select it and enter one in the inspector.`, ...at });
        continue;
      }
      const error = unitarityError(op.matrix);
      if (!(error < 1e-6)) {
        errors.push({ severity: "error", message: `${name} at column ${op.column + 1} is not unitary (U†U differs from I by ${error.toExponential(1)}). Quantum gates must preserve probability.`, ...at });
        continue;
      }
    }

    if (op.condition) {
      const bits = conditionBits(op.condition);
      const { value } = op.condition;
      if (
        bits.length === 0 ||
        bits.some((q) => !Number.isInteger(q) || q < 0 || q >= qubits) ||
        new Set(bits).size !== bits.length ||
        !Number.isInteger(value) ||
        value < 0 ||
        value >= 2 ** bits.length
      ) {
        errors.push({ severity: "error", message: `${name} has an invalid classical condition.`, ...at });
        continue;
      }
      for (const qubit of bits) {
        const measured = measuredAt.get(qubit);
        if (measured === undefined || measured >= op.column) {
          warnings.push({
            severity: "warning",
            message: `${name} at column ${op.column + 1} is conditioned on c[${qubit}], but q${qubit} is not measured in an earlier column, so that bit is always 0.`,
            ...at,
          });
        }
      }
    }

    for (const param of op.params ?? []) {
      if (typeof param === "string") {
        for (const symbol of expressionSymbols(param)) {
          if (!(symbol in symbols)) {
            errors.push({ severity: "error", message: `${name} uses parameter "${symbol}", which has no value yet. Add it in the Parameters panel.`, ...at });
          }
        }
      }
    }

    // Each column: no two operations may draw over the same wire.
    const [from, to] = operationSpan(op, blocks);
    const list = spans.get(op.column) ?? [];
    const clash = list.find((item) => item.from <= to && from <= item.to);

    if (clash) {
      errors.push({
        severity: "error",
        message: `${name} and ${clash.name} overlap in column ${op.column + 1}. Move one of them to another column.`,
        ...at,
      });
    } else {
      list.push({ id: op.id, from, to, name });
      spans.set(op.column, list);
    }
  }

  if (errors.length === 0) {
    try {
      flattenCircuit(ops, blocks, symbols);
    } catch (error) {
      const op = error instanceof CircuitBuildError && error.gateId ? ops.find((item) => item.id === error.gateId) : undefined;
      errors.push({
        severity: "error",
        message: error instanceof Error ? error.message : "The circuit could not be built.",
        column: op?.column,
        qubit: op?.qubit,
        gateId: op?.id,
      });
    }
  }

  if (ops.length === 0) {
    warnings.push({ severity: "warning", message: "The circuit is empty. Drag a gate from the palette onto a wire." });
  }

  return { valid: errors.length === 0, errors, warnings };
}
