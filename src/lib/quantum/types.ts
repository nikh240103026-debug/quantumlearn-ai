export type Complex = {
  re: number;
  im: number;
};

/**
 * Gate names stored on an operation.
 *
 * Any unitary gate may carry `controls` (CNOT = X with one control,
 * Toffoli = X with two, Fredkin = SWAP with one, CP = P with one …).
 * "CNOT" and "CZ" are legacy names kept so circuits saved before v2
 * still load; new circuits use X / Z with controls.
 */
export type QuantumGate =
  | "I"
  | "X"
  | "Y"
  | "Z"
  | "H"
  | "S"
  | "SDG"
  | "T"
  | "TDG"
  | "SX"
  | "SXDG"
  | "RX"
  | "RY"
  | "RZ"
  | "P"
  | "U"
  | "SWAP"
  | "RXX"
  | "RYY"
  | "RZZ"
  | "ISWAP"
  | "ECR"
  | "GPHASE"
  | "MATRIX"
  | "MATRIX2"
  | "M"
  | "RESET"
  | "BARRIER"
  | "BLOCK"
  | "CNOT"
  | "CZ";

/** A numeric angle in radians, or an expression such as "pi/4" or "2*theta". */
export type GateParam = number | string;

/**
 * Classical condition. Single bit: { qubit, value: 0 | 1 }. Several bits:
 * { qubits: [a, b, ...], value } where the bits read as a binary number,
 * first listed = most significant (bit q is written by M on qubit q).
 */
export type ClassicalCondition =
  | { qubit: number; value: number; qubits?: undefined }
  | { qubits: number[]; value: number; qubit?: undefined };

/** Complex matrix entries [re, im], row-major. */
export type MatrixEntries = Array<[number, number]>;

export type CircuitGate = {
  id: string;
  gate: QuantumGate;

  /** First target qubit (for a BLOCK, the top qubit it spans). */
  qubit: number;

  /** Time/moment position in the circuit. */
  column: number;

  /** Control qubits (all must be |1⟩ for the gate to act). */
  controls?: number[];

  /** Open controls: qubits that must be |0⟩ for the gate to act. */
  negControls?: number[];

  /** MATRIX / MATRIX2: the unitary (4 or 16 entries). */
  matrix?: MatrixEntries;

  /** M only: measure in the X or Y basis instead of Z. */
  basis?: "X" | "Y";

  /** Second target for two-target gates (SWAP, RXX, RYY, RZZ). */
  target2?: number;

  /** Gate angles (radians or expressions). */
  params?: GateParam[];

  /** Apply only if the classical bit has this value. */
  condition?: ClassicalCondition;

  /** BLOCK only: id of the custom gate definition. */
  blockId?: string;

  /** BLOCK only: apply the inverse (dagger) of the block. */
  inverse?: boolean;

  /**
   * Legacy (v1) single control, or the partner qubit of a v1 SWAP.
   * Read only through `normalizeGate`; new code never writes it.
   */
  controlQubit?: number;
};

/** An operation with resolved numeric params and no blocks or legacy fields. */
export type PrimitiveOp = {
  id: string;
  gate: Exclude<QuantumGate, "BLOCK" | "CNOT" | "CZ">;
  qubit: number;
  column: number;
  controls?: number[];
  target2?: number;
  params?: number[];
  matrix?: MatrixEntries;
  condition?: ClassicalCondition;
};

export type CustomGateDefinition = {
  id: string;
  name: string;
  /** Number of consecutive qubits the block spans. */
  size: number;
  /** Operations relative to the block (qubit 0 = top of the block). */
  ops: CircuitGate[];
  description?: string;
  /** Built-in generator, so the definition can be rebuilt for any size. */
  builtin?: "qft" | "grover-diffuser" | "phase-oracle";
  /** phase-oracle: marked bitstrings. */
  marked?: string[];
};

export type NoiseModel = {
  depolarizing1q: number;
  depolarizing2q: number;
  amplitudeDamping: number;
  phaseDamping: number;
  readout: number;
};

/** Everything needed to rebuild a circuit: saved files, share links, templates. */
export type CircuitDocument = {
  version: 2;
  name?: string;
  qubits: number;
  columns: number;
  ops: CircuitGate[];
  blocks: CustomGateDefinition[];
  /** Symbolic parameter values, e.g. { theta: 0.5 }. */
  params: Record<string, number>;
  noise?: NoiseModel | null;
  /** Pauli-sum observable, e.g. "Z0 Z1 + 0.5 X0". */
  observable?: string;
};

export type CircuitValidationIssue = {
  type:
    | "invalid_qubit"
    | "invalid_column"
    | "missing_control"
    | "invalid_control"
    | "collision"
    | "unsupported_gate";

  message: string;

  gateId?: string;
};

export type CircuitValidationResult = {
  valid: boolean;
  issues: CircuitValidationIssue[];
};

export type CircuitIR = {
  version: 1;
  qubits: number;

  moments: Array<{
    column: number;

    operations: Array<{
      id: string;
      gate: QuantumGate;
      targets: number[];
      controls?: number[];
    }>;
  }>;
};
