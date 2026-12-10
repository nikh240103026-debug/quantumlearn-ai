/**
 * Rewrites gates that OpenQASM cannot express directly into standard ones.
 * Every rule is checked against the exact matrices in
 * tests/quantum-advanced.test.ts.
 */

import type { MatrixEntries, PrimitiveOp } from "./types";

export class DecomposeError extends Error {}

/**
 * U = e^{iβ} · U3(θ, φ, λ) for any 2×2 unitary (Qiskit's U convention).
 */
export function zyz(entries: MatrixEntries): { theta: number; phi: number; lambda: number; phase: number } {
  const [u00, u01, u10, u11] = entries;
  const abs = ([re, im]: [number, number]) => Math.hypot(re, im);
  const arg = ([re, im]: [number, number]) => Math.atan2(im, re);
  const neg = ([re, im]: [number, number]): [number, number] => [-re, -im];

  const theta = 2 * Math.atan2(abs(u10), abs(u00));

  if (abs(u00) > 1e-9 && abs(u10) > 1e-9) {
    const phase = arg(u00);
    return { theta, phi: arg(u10) - phase, lambda: arg(neg(u01)) - phase, phase };
  }

  if (abs(u00) > 1e-9) {
    // Diagonal: U = e^{iβ} diag(1, e^{i(φ+λ)})
    const phase = arg(u00);
    return { theta: 0, phi: 0, lambda: arg(u11) - phase, phase };
  }

  // Anti-diagonal: θ = π
  const phase = arg(u10);
  return { theta: Math.PI, phi: 0, lambda: arg(neg(u01)) - phase, phase };
}

type Emit = Omit<PrimitiveOp, "id" | "column">;

/** Apply the op's controls and condition to each gate of a decomposition. */
function withContext(op: PrimitiveOp, list: Emit[]): Emit[] {
  const controls = op.controls ?? [];
  return list.flatMap((item) => {
    if (item.gate === "GPHASE" && controls.length) {
      const rest = controls.slice(0, -1);
      return [{ gate: "P" as const, qubit: controls[controls.length - 1], params: item.params, ...(rest.length ? { controls: rest } : {}), ...(op.condition ? { condition: op.condition } : {}) }];
    }
    const all = [...controls, ...(item.controls ?? [])];
    return [{ ...item, ...(all.length ? { controls: all } : {}), ...(op.condition ? { condition: op.condition } : {}) }];
  });
}

/** Expand ISWAP, ECR and 1-qubit MATRIX into gates every QASM version knows. */
export function qasmFriendly(ops: PrimitiveOp[], options: { keepGlobalPhase: boolean }): PrimitiveOp[] {
  const out: PrimitiveOp[] = [];

  const push = (op: PrimitiveOp, list: Emit[]) => {
    for (const item of withContext(op, list)) {
      if (item.gate === "GPHASE" && !options.keepGlobalPhase && !item.controls?.length) continue;
      out.push({ ...item, id: `${op.id}:${out.length}`, column: out.length });
    }
  };

  for (const op of ops) {
    const a = op.qubit;
    const b = op.target2 ?? -1;

    if (op.gate === "ISWAP") {
      push(op, [
        { gate: "S", qubit: a },
        { gate: "S", qubit: b },
        { gate: "H", qubit: a },
        { gate: "X", qubit: b, controls: [a] },
        { gate: "X", qubit: a, controls: [b] },
        { gate: "H", qubit: b },
      ]);
    } else if (op.gate === "ECR") {
      // ECR = RZX(−π/4) · X_a · RZX(π/4) (so RZX(π/4) runs first), RZX(θ) = H_b RZZ(θ) H_b
      push(op, [
        { gate: "H", qubit: b },
        { gate: "RZZ", qubit: a, target2: b, params: [Math.PI / 4] },
        { gate: "H", qubit: b },
        { gate: "X", qubit: a },
        { gate: "H", qubit: b },
        { gate: "RZZ", qubit: a, target2: b, params: [-Math.PI / 4] },
        { gate: "H", qubit: b },
      ]);
    } else if (op.gate === "MATRIX") {
      const { theta, phi, lambda, phase } = zyz(op.matrix ?? []);
      push(op, [
        { gate: "U", qubit: a, params: [theta, phi, lambda] },
        { gate: "GPHASE", qubit: a, params: [phase] },
      ]);
    } else if (op.gate === "MATRIX2") {
      throw new DecomposeError(
        "OpenQASM can't express an arbitrary 4×4 matrix gate. Export Qiskit, Cirq or PennyLane code instead (they support it directly).",
      );
    } else {
      out.push({ ...op, column: out.length });
    }
  }

  return out;
}
