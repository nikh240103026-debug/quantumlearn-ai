/**
 * Gate registry: one place that knows every gate's arity, parameters,
 * matrix, inverse, display name and teaching description. The
 * simulator, validator, code generators and editor all read from here.
 */

import type {
  CircuitGate,
  GateParam,
  MatrixEntries,
  PrimitiveOp,
  QuantumGate,
} from "./types";

export type PrimitiveGate = PrimitiveOp["gate"];

export type GateCategory =
  | "pauli"
  | "clifford"
  | "phase"
  | "rotation"
  | "multi"
  | "nonunitary";

export type GateInfo = {
  name: PrimitiveGate;
  label: string;
  title: string;
  description: string;
  category: GateCategory;
  targets: 1 | 2 | 0;
  params: string[];
  defaultParams?: GateParam[];
  unitary: boolean;
};

export const GATE_INFO: Record<PrimitiveGate, GateInfo> = {
  I: { name: "I", label: "I", title: "Identity", description: "Does nothing. Useful as a placeholder or to model idle time under noise.", category: "pauli", targets: 1, params: [], unitary: true },
  X: { name: "X", label: "X", title: "Pauli-X (NOT)", description: "Bit flip: |0⟩ ↔ |1⟩. A π rotation about the X axis of the Bloch sphere.", category: "pauli", targets: 1, params: [], unitary: true },
  Y: { name: "Y", label: "Y", title: "Pauli-Y", description: "Bit and phase flip: |0⟩ → i|1⟩, |1⟩ → −i|0⟩. A π rotation about Y.", category: "pauli", targets: 1, params: [], unitary: true },
  Z: { name: "Z", label: "Z", title: "Pauli-Z", description: "Phase flip: |1⟩ → −|1⟩. A π rotation about Z; leaves |0⟩ and |1⟩ populations unchanged.", category: "pauli", targets: 1, params: [], unitary: true },
  H: { name: "H", label: "H", title: "Hadamard", description: "Maps |0⟩ → |+⟩ and |1⟩ → |−⟩, creating equal superposition. Swaps the X and Z bases.", category: "clifford", targets: 1, params: [], unitary: true },
  S: { name: "S", label: "S", title: "S (√Z)", description: "Phase gate diag(1, i): a π/2 rotation about Z. S·S = Z.", category: "clifford", targets: 1, params: [], unitary: true },
  SDG: { name: "SDG", label: "S†", title: "S-dagger", description: "Inverse of S: diag(1, −i), a −π/2 rotation about Z.", category: "clifford", targets: 1, params: [], unitary: true },
  T: { name: "T", label: "T", title: "T (π/8)", description: "diag(1, e^{iπ/4}): a π/4 rotation about Z. With H and CNOT it forms a universal gate set.", category: "phase", targets: 1, params: [], unitary: true },
  TDG: { name: "TDG", label: "T†", title: "T-dagger", description: "Inverse of T: diag(1, e^{−iπ/4}).", category: "phase", targets: 1, params: [], unitary: true },
  SX: { name: "SX", label: "√X", title: "Square root of X", description: "√X: two of them make an X. A native gate on many superconducting devices.", category: "clifford", targets: 1, params: [], unitary: true },
  SXDG: { name: "SXDG", label: "√X†", title: "√X-dagger", description: "Inverse of √X.", category: "clifford", targets: 1, params: [], unitary: true },
  RX: { name: "RX", label: "RX", title: "X rotation", description: "RX(θ) = exp(−iθX/2): rotates the Bloch vector by θ about the X axis.", category: "rotation", targets: 1, params: ["θ"], defaultParams: ["pi/2"], unitary: true },
  RY: { name: "RY", label: "RY", title: "Y rotation", description: "RY(θ) = exp(−iθY/2): rotates by θ about Y. Real amplitudes, common in variational ansätze.", category: "rotation", targets: 1, params: ["θ"], defaultParams: ["pi/2"], unitary: true },
  RZ: { name: "RZ", label: "RZ", title: "Z rotation", description: "RZ(θ) = diag(e^{−iθ/2}, e^{iθ/2}): rotates by θ about Z. Equals P(θ) up to a global phase, which matters once the gate is controlled.", category: "rotation", targets: 1, params: ["θ"], defaultParams: ["pi/2"], unitary: true },
  P: { name: "P", label: "P", title: "Phase", description: "P(λ) = diag(1, e^{iλ}). Controlled-P is the building block of the quantum Fourier transform.", category: "phase", targets: 1, params: ["λ"], defaultParams: ["pi/4"], unitary: true },
  U: { name: "U", label: "U", title: "General single-qubit gate", description: "U(θ, φ, λ): any single-qubit unitary up to global phase (Qiskit convention).", category: "rotation", targets: 1, params: ["θ", "φ", "λ"], defaultParams: ["pi/2", "0", "pi"], unitary: true },
  SWAP: { name: "SWAP", label: "SWAP", title: "SWAP", description: "Exchanges the states of two qubits. Equivalent to three CNOTs.", category: "multi", targets: 2, params: [], unitary: true },
  RXX: { name: "RXX", label: "RXX", title: "XX interaction", description: "RXX(θ) = exp(−iθ X⊗X / 2). Native on trapped-ion hardware (Mølmer–Sørensen).", category: "multi", targets: 2, params: ["θ"], defaultParams: ["pi/2"], unitary: true },
  RYY: { name: "RYY", label: "RYY", title: "YY interaction", description: "RYY(θ) = exp(−iθ Y⊗Y / 2).", category: "multi", targets: 2, params: ["θ"], defaultParams: ["pi/2"], unitary: true },
  RZZ: { name: "RZZ", label: "RZZ", title: "ZZ interaction", description: "RZZ(θ) = exp(−iθ Z⊗Z / 2). The cost layer of QAOA for MaxCut.", category: "multi", targets: 2, params: ["θ"], defaultParams: ["gamma"], unitary: true },
  ISWAP: { name: "ISWAP", label: "iSW", title: "iSWAP", description: "Swaps |01⟩ and |10⟩ with a phase i. Native on Google and Rigetti superconducting chips.", category: "multi", targets: 2, params: [], unitary: true },
  ECR: { name: "ECR", label: "ECR", title: "Echoed cross-resonance", description: "IBM's native two-qubit gate: (X⊗I − Y⊗X)/√2. Equivalent to a CNOT up to single-qubit gates.", category: "multi", targets: 2, params: [], unitary: true },
  GPHASE: { name: "GPHASE", label: "e^iθ", title: "Global phase", description: "Multiplies the whole state by e^{iθ}. Alone it has no observable effect; controlled, it becomes a relative phase (a phase gate on the control).", category: "phase", targets: 1, params: ["θ"], defaultParams: ["pi/2"], unitary: true },
  MATRIX: { name: "MATRIX", label: "U₂", title: "Custom 2×2 unitary", description: "Any single-qubit unitary you type in as a matrix. The lab checks that it is unitary.", category: "rotation", targets: 1, params: [], unitary: true },
  MATRIX2: { name: "MATRIX2", label: "U₄", title: "Custom 4×4 unitary", description: "Any two-qubit unitary you type in as a matrix (basis |00⟩, |01⟩, |10⟩, |11⟩ with the upper qubit first).", category: "multi", targets: 2, params: [], unitary: true },
  M: { name: "M", label: "M", title: "Measure", description: "Measures the qubit in the Z basis and stores the result in classical bit c[q]. Later gates can be conditioned on it.", category: "nonunitary", targets: 1, params: [], unitary: false },
  RESET: { name: "RESET", label: "|0⟩", title: "Reset", description: "Resets the qubit to |0⟩ (measure, then flip if 1). Lets an ancilla be reused.", category: "nonunitary", targets: 1, params: [], unitary: false },
  BARRIER: { name: "BARRIER", label: "┊", title: "Barrier", description: "Visual separator. Has no effect on the simulation.", category: "nonunitary", targets: 1, params: [], unitary: false },
};

export const PRIMITIVE_GATES = Object.keys(GATE_INFO) as PrimitiveGate[];

export function isPrimitiveGate(value: unknown): value is PrimitiveGate {
  return typeof value === "string" && value in GATE_INFO;
}

export function isKnownGate(value: unknown): value is QuantumGate {
  return (
    isPrimitiveGate(value) ||
    value === "BLOCK" ||
    value === "CNOT" ||
    value === "CZ"
  );
}

/* ------------------------------------------------------------------ */
/* Palette presets                                                     */
/* ------------------------------------------------------------------ */

export type PalettePreset = {
  key: string;
  label: string;
  title: string;
  description: string;
  gate: PrimitiveGate;
  /** Controls placed above the target (offsets −1, −2 …). */
  controls: number;
  section: "Single qubit" | "Rotations" | "Multi-qubit" | "Controlled" | "Measurement & control";
  /** Measurement basis for M presets. */
  basis?: "X" | "Y";
};

const P = (
  key: string,
  gate: PrimitiveGate,
  controls: number,
  section: PalettePreset["section"],
  label?: string,
  title?: string,
  description?: string,
): PalettePreset => ({
  key,
  gate,
  controls,
  section,
  label: label ?? GATE_INFO[gate].label,
  title: title ?? GATE_INFO[gate].title,
  description: description ?? GATE_INFO[gate].description,
});

export const PALETTE: PalettePreset[] = [
  P("H", "H", 0, "Single qubit"),
  P("X", "X", 0, "Single qubit"),
  P("Y", "Y", 0, "Single qubit"),
  P("Z", "Z", 0, "Single qubit"),
  P("S", "S", 0, "Single qubit"),
  P("SDG", "SDG", 0, "Single qubit"),
  P("T", "T", 0, "Single qubit"),
  P("TDG", "TDG", 0, "Single qubit"),
  P("SX", "SX", 0, "Single qubit"),
  P("SXDG", "SXDG", 0, "Single qubit"),
  P("I", "I", 0, "Single qubit"),

  P("RX", "RX", 0, "Rotations"),
  P("RY", "RY", 0, "Rotations"),
  P("RZ", "RZ", 0, "Rotations"),
  P("P", "P", 0, "Rotations"),
  P("U", "U", 0, "Rotations"),
  P("GPHASE", "GPHASE", 0, "Rotations"),
  P("MATRIX", "MATRIX", 0, "Rotations"),

  P("SWAP", "SWAP", 0, "Multi-qubit"),
  P("RXX", "RXX", 0, "Multi-qubit"),
  P("RYY", "RYY", 0, "Multi-qubit"),
  P("RZZ", "RZZ", 0, "Multi-qubit"),
  P("ISWAP", "ISWAP", 0, "Multi-qubit"),
  P("ECR", "ECR", 0, "Multi-qubit"),
  P("MATRIX2", "MATRIX2", 0, "Multi-qubit"),

  P("CNOT", "X", 1, "Controlled", "CX", "CNOT (controlled-X)", "Flips the target when the control is |1⟩. With H it creates entanglement."),
  P("CY", "Y", 1, "Controlled", "CY", "Controlled-Y", "Applies Y to the target when the control is |1⟩."),
  P("CZ", "Z", 1, "Controlled", "CZ", "Controlled-Z", "Adds a −1 phase to |11⟩. Symmetric: control and target are interchangeable."),
  P("CH", "H", 1, "Controlled", "CH", "Controlled-Hadamard", "Applies H to the target when the control is |1⟩."),
  P("CP", "P", 1, "Controlled", "CP", "Controlled-phase", "Adds phase e^{iλ} to |11⟩. The core of the QFT and phase estimation."),
  P("CRX", "RX", 1, "Controlled", "CRX", "Controlled-RX", "RX(θ) on the target when the control is |1⟩."),
  P("CRY", "RY", 1, "Controlled", "CRY", "Controlled-RY", "RY(θ) on the target when the control is |1⟩."),
  P("CRZ", "RZ", 1, "Controlled", "CRZ", "Controlled-RZ", "RZ(θ) on the target when the control is |1⟩."),
  P("CCX", "X", 2, "Controlled", "CCX", "Toffoli (CCX)", "Flips the target only when both controls are |1⟩. Universal for reversible classical logic."),
  P("CCZ", "Z", 2, "Controlled", "CCZ", "Controlled-controlled-Z", "Adds a −1 phase to |111⟩. Used in 3-qubit Grover oracles."),
  P("CSWAP", "SWAP", 1, "Controlled", "CSWAP", "Fredkin (CSWAP)", "Swaps two targets when the control is |1⟩. Used in the swap test."),

  P("M", "M", 0, "Measurement & control"),
  { ...P("MX", "M", 0, "Measurement & control", "Mx", "Measure in the X basis", "Measures along X: |+⟩ gives 0 and |−⟩ gives 1 (H, measure, H). The qubit is left in |+⟩ or |−⟩."), basis: "X" },
  { ...P("MY", "M", 0, "Measurement & control", "My", "Measure in the Y basis", "Measures along Y: |+i⟩ gives 0 and |−i⟩ gives 1. The qubit is left in |+i⟩ or |−i⟩."), basis: "Y" },
  P("RESET", "RESET", 0, "Measurement & control"),
  P("BARRIER", "BARRIER", 0, "Measurement & control"),
];

/* ------------------------------------------------------------------ */
/* Matrices                                                            */
/* ------------------------------------------------------------------ */

/** Row-major complex matrix as interleaved [re, im] pairs. */
export type Matrix = Float64Array;

function mat(entries: Array<[number, number]>): Matrix {
  const out = new Float64Array(entries.length * 2);

  entries.forEach(([re, im], index) => {
    out[index * 2] = re;
    out[index * 2 + 1] = im;
  });

  return out;
}

const R = Math.SQRT1_2;

const cis = (angle: number): [number, number] => [
  Math.cos(angle),
  Math.sin(angle),
];

/** 2x2 (one target) or 4x4 (two targets) matrix for a unitary primitive. */
export function matrixFromEntries(entries: MatrixEntries): Matrix {
  return mat(entries.map(([re, im]) => [re, im] as [number, number]));
}

export const IDENTITY2: MatrixEntries = [[1, 0], [0, 0], [0, 0], [1, 0]];
export const IDENTITY4: MatrixEntries = Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? [1, 0] : [0, 0]) as [number, number]);

/** max |(U†U − I)_ij| — 0 for an exact unitary. */
export function unitarityError(entries: MatrixEntries): number {
  const n = Math.round(Math.sqrt(entries.length));
  let worst = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let re = 0;
      let im = 0;
      for (let k = 0; k < n; k++) {
        const [ar, ai] = entries[k * n + r];
        const [br, bi] = entries[k * n + c];
        // conj(a) * b
        re += ar * br + ai * bi;
        im += ar * bi - ai * br;
      }
      worst = Math.max(worst, Math.abs(re - (r === c ? 1 : 0)), Math.abs(im));
    }
  }
  return worst;
}

/** Conjugate transpose of a square matrix. */
export function daggerEntries(entries: MatrixEntries): MatrixEntries {
  const n = Math.round(Math.sqrt(entries.length));
  const out: MatrixEntries = new Array(entries.length);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const [re, im] = entries[c * n + r];
      out[r * n + c] = [re, -im];
    }
  }
  return out;
}

const ISWAP_ENTRIES: MatrixEntries = [
  [1, 0], [0, 0], [0, 0], [0, 0],
  [0, 0], [0, 0], [0, 1], [0, 0],
  [0, 0], [0, 1], [0, 0], [0, 0],
  [0, 0], [0, 0], [0, 0], [1, 0],
];

// (X⊗I − Y⊗X)/√2 with the first factor on `qubit` (high bit).
const ECR_ENTRIES: MatrixEntries = [
  [0, 0], [0, 0], [R, 0], [0, R],
  [0, 0], [0, 0], [0, R], [R, 0],
  [R, 0], [0, -R], [0, 0], [0, 0],
  [0, -R], [R, 0], [0, 0], [0, 0],
];

export function gateMatrix(
  gate: PrimitiveGate,
  params: number[] = [],
  entries?: MatrixEntries,
): Matrix {
  const [a = 0, b = 0, c = 0] = params;

  switch (gate) {
    case "MATRIX":
      return matrixFromEntries(entries ?? IDENTITY2);
    case "MATRIX2":
      return matrixFromEntries(entries ?? IDENTITY4);
    case "ISWAP":
      return matrixFromEntries(ISWAP_ENTRIES);
    case "ECR":
      return matrixFromEntries(ECR_ENTRIES);
    case "GPHASE":
      return mat([cis(a), [0, 0], [0, 0], cis(a)]);
    case "I":
      return mat([[1, 0], [0, 0], [0, 0], [1, 0]]);
    case "X":
      return mat([[0, 0], [1, 0], [1, 0], [0, 0]]);
    case "Y":
      return mat([[0, 0], [0, -1], [0, 1], [0, 0]]);
    case "Z":
      return mat([[1, 0], [0, 0], [0, 0], [-1, 0]]);
    case "H":
      return mat([[R, 0], [R, 0], [R, 0], [-R, 0]]);
    case "S":
      return mat([[1, 0], [0, 0], [0, 0], [0, 1]]);
    case "SDG":
      return mat([[1, 0], [0, 0], [0, 0], [0, -1]]);
    case "T":
      return mat([[1, 0], [0, 0], [0, 0], [R, R]]);
    case "TDG":
      return mat([[1, 0], [0, 0], [0, 0], [R, -R]]);
    case "SX":
      return mat([[0.5, 0.5], [0.5, -0.5], [0.5, -0.5], [0.5, 0.5]]);
    case "SXDG":
      return mat([[0.5, -0.5], [0.5, 0.5], [0.5, 0.5], [0.5, -0.5]]);
    case "RX": {
      const cs = Math.cos(a / 2);
      const sn = Math.sin(a / 2);
      return mat([[cs, 0], [0, -sn], [0, -sn], [cs, 0]]);
    }
    case "RY": {
      const cs = Math.cos(a / 2);
      const sn = Math.sin(a / 2);
      return mat([[cs, 0], [-sn, 0], [sn, 0], [cs, 0]]);
    }
    case "RZ":
      return mat([cis(-a / 2), [0, 0], [0, 0], cis(a / 2)]);
    case "P":
      return mat([[1, 0], [0, 0], [0, 0], cis(a)]);
    case "U": {
      // U(θ, φ, λ)
      const cs = Math.cos(a / 2);
      const sn = Math.sin(a / 2);
      const [lr, li] = cis(c);
      const [pr, pi] = cis(b);
      const [plr, pli] = cis(b + c);
      return mat([
        [cs, 0],
        [-lr * sn, -li * sn],
        [pr * sn, pi * sn],
        [plr * cs, pli * cs],
      ]);
    }
    case "SWAP":
      return mat([
        [1, 0], [0, 0], [0, 0], [0, 0],
        [0, 0], [0, 0], [1, 0], [0, 0],
        [0, 0], [1, 0], [0, 0], [0, 0],
        [0, 0], [0, 0], [0, 0], [1, 0],
      ]);
    case "RXX": {
      const cs = Math.cos(a / 2);
      const sn = Math.sin(a / 2);
      return mat([
        [cs, 0], [0, 0], [0, 0], [0, -sn],
        [0, 0], [cs, 0], [0, -sn], [0, 0],
        [0, 0], [0, -sn], [cs, 0], [0, 0],
        [0, -sn], [0, 0], [0, 0], [cs, 0],
      ]);
    }
    case "RYY": {
      const cs = Math.cos(a / 2);
      const sn = Math.sin(a / 2);
      return mat([
        [cs, 0], [0, 0], [0, 0], [0, sn],
        [0, 0], [cs, 0], [0, -sn], [0, 0],
        [0, 0], [0, -sn], [cs, 0], [0, 0],
        [0, sn], [0, 0], [0, 0], [cs, 0],
      ]);
    }
    case "RZZ": {
      const m = cis(-a / 2);
      const p = cis(a / 2);
      return mat([
        m, [0, 0], [0, 0], [0, 0],
        [0, 0], p, [0, 0], [0, 0],
        [0, 0], [0, 0], p, [0, 0],
        [0, 0], [0, 0], [0, 0], m,
      ]);
    }
    default:
      throw new Error(`${gate} has no matrix`);
  }
}

/* ------------------------------------------------------------------ */
/* Inverses                                                            */
/* ------------------------------------------------------------------ */

const SELF_INVERSE = new Set<PrimitiveGate>([
  "I", "X", "Y", "Z", "H", "SWAP", "ECR", "BARRIER",
]);

const INVERSE_PAIRS: Partial<Record<PrimitiveGate, PrimitiveGate>> = {
  S: "SDG",
  SDG: "S",
  T: "TDG",
  TDG: "T",
  SX: "SXDG",
  SXDG: "SX",
};

const negate = (param: GateParam): GateParam =>
  typeof param === "number" ? -param : `-(${param})`;

/** Dagger of a single operation (params may stay symbolic). */
export function invertOperation(op: CircuitGate): CircuitGate {
  const gate = op.gate;

  if (gate === "M" || gate === "RESET") {
    throw new Error("Measurements and resets cannot be inverted.");
  }

  if (gate === "BLOCK") {
    return { ...op, inverse: !op.inverse };
  }

  if (gate === "CNOT" || gate === "CZ" || SELF_INVERSE.has(gate as PrimitiveGate)) {
    return { ...op };
  }

  const pair = INVERSE_PAIRS[gate as PrimitiveGate];

  if (pair) {
    return { ...op, gate: pair };
  }

  if (gate === "MATRIX" || gate === "MATRIX2") {
    return { ...op, matrix: daggerEntries(op.matrix ?? (gate === "MATRIX" ? IDENTITY2 : IDENTITY4)) };
  }

  if (gate === "ISWAP") {
    return { ...op, gate: "MATRIX2", matrix: daggerEntries(ISWAP_ENTRIES) };
  }

  const params = op.params ?? [];

  if (gate === "U") {
    // U(θ, φ, λ)† = U(−θ, −λ, −φ)
    const [theta = 0, phi = 0, lambda = 0] = params;
    return { ...op, params: [negate(theta), negate(lambda), negate(phi)] };
  }

  return { ...op, params: params.map(negate) };
}

/* ------------------------------------------------------------------ */
/* Display                                                             */
/* ------------------------------------------------------------------ */

/** The textbook name of an operation, e.g. X + 2 controls → "Toffoli". */
export function displayName(op: Pick<CircuitGate, "gate" | "controls" | "negControls" | "basis">): string {
  const controls = (op.controls?.length ?? 0) + (op.negControls?.length ?? 0);
  const gate = op.gate;

  if (gate === "M" && op.basis) return `Measure in the ${op.basis} basis`;
  if (gate === "CNOT") return "CNOT";
  if (gate === "CZ") return "CZ";
  if (gate === "BLOCK") return "Block";

  const info = GATE_INFO[gate as PrimitiveGate];

  if (!info) return gate;
  if (controls === 0) return info.title;

  if (gate === "X" && !op.negControls?.length) return controls === 1 ? "CNOT" : controls === 2 ? "Toffoli (CCX)" : `Multi-controlled X (${controls} controls)`;
  if (gate === "Z") return controls === 1 ? "Controlled-Z" : controls === 2 ? "CCZ" : `Multi-controlled Z (${controls} controls)`;
  if (gate === "SWAP" && controls === 1) return "Fredkin (CSWAP)";

  const openOnly = !op.controls?.length && Boolean(op.negControls?.length);
  const prefix = openOnly
    ? controls === 1 ? "Open-controlled " : `${controls}-open-controlled `
    : controls === 1 ? "Controlled-" : `${controls}-controlled `;
  return `${prefix}${info.label}`;
}

export function shortLabel(op: Pick<CircuitGate, "gate" | "controls" | "basis">): string {
  if (op.gate === "M" && op.basis) return `M${op.basis.toLowerCase()}`;
  if (op.gate === "CNOT") return "X";
  if (op.gate === "CZ") return "Z";
  return GATE_INFO[op.gate as PrimitiveGate]?.label ?? op.gate;
}

export function paramCount(gate: QuantumGate): number {
  return GATE_INFO[gate as PrimitiveGate]?.params.length ?? 0;
}

export function defaultParams(gate: QuantumGate): GateParam[] | undefined {
  const info = GATE_INFO[gate as PrimitiveGate];

  if (!info || info.params.length === 0) return undefined;

  return info.defaultParams ?? info.params.map(() => "pi/2");
}

export const CATEGORY_COLORS: Record<GateCategory | "block" | "control", string> = {
  pauli: "#3b82f6",
  clifford: "#6366f1",
  phase: "#8b5cf6",
  rotation: "#0ea5e9",
  multi: "#14b8a6",
  nonunitary: "#64748b",
  block: "#d97706",
  control: "#3b82f6",
};

export function gateColor(gate: QuantumGate): string {
  if (gate === "BLOCK") return CATEGORY_COLORS.block;
  if (gate === "CNOT") return CATEGORY_COLORS.pauli;
  if (gate === "CZ") return CATEGORY_COLORS.pauli;
  const info = GATE_INFO[gate as PrimitiveGate];
  return info ? CATEGORY_COLORS[info.category] : CATEGORY_COLORS.nonunitary;
}
