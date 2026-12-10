import type {
  NoiseModel,
  PrimitiveOp,
} from "@/lib/quantum/types";

export type QuantumBackend =
  | "local"
  | "qiskit-aer"
  | "pennylane"
  | "cirq"
  | "qbraid";

export type BackendExecutionRequest = {
  backend: QuantumBackend;
  qubits: number;
  /** Flattened v2 circuit (see quantum-api/CIRCUIT_FORMAT.md). */
  circuit: PrimitiveOp[];
  shots: number;
  noise?: NoiseModel | null;
};

export type ComplexResult = {
  re: number;
  im: number;
};

export type BackendExecutionResult = {
  success: boolean;

  backend: QuantumBackend;

  /*
   * qBraid's QIR simulator returns measurement
   * counts rather than an exact statevector.
   */
  statevector: ComplexResult[] | null;

  probabilities: number[];

  probabilityMap: Record<
    string,
    number
  >;

  counts: Record<
    string,
    number
  >;

  executionTimeMs?: number;

  error?: string;

  device?: string;

  jobId?: string;

  shots?: number;

  qasm?: string;

  qbraidStatus?: string;

  /** M / RESET / conditions were simulated as branches. */
  measurementCollapse?: boolean;

  /** A noise model was applied (statevector is then null). */
  noisy?: boolean;

  /** Probabilities were estimated from shots rather than computed exactly. */
  approximateProbabilities?: boolean;
};

export type BackendInfo = {
  id: QuantumBackend;
  name: string;
  description: string;
  type:
    | "local"
    | "framework"
    | "cloud";
  available: boolean;
};