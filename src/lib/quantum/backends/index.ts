import type {
  BackendInfo,
  QuantumBackend,
} from "./types";

export const QUANTUM_BACKENDS: BackendInfo[] = [
  {
    id: "local",
    name: "QuantumLearn Simulator",
    description:
      "Runs inside this web page: instant results, no sign-in needed.",
    type: "local",
    available: true,
  },

  {
    id: "qiskit-aer",
    name: "Qiskit Aer",
    description:
      "IBM's Qiskit Aer simulator on our servers. Exact noise for larger circuits.",
    type: "framework",
    available: true,
  },

  {
    id: "pennylane",
    name: "PennyLane",
    description:
      "Xanadu's PennyLane simulator on our servers.",
    type: "framework",
    available: true,
  },

  {
    id: "cirq",
    name: "Cirq",
    description:
      "Google's Cirq simulator on our servers.",
    type: "framework",
    available: true,
  },

  {
    id: "qbraid",
    name: "qBraid QIR Simulator",
    description:
      "qBraid's cloud QIR simulator. Ideal circuits only: no noise, measurements at the end.",
    type: "cloud",
    available: true,
  },
];

export function isQuantumBackend(
  value: unknown,
): value is QuantumBackend {
  return (
    value === "local" ||
    value === "qiskit-aer" ||
    value === "pennylane" ||
    value === "cirq" ||
    value === "qbraid"
  );
}

export function getBackendInfo(
  backend: QuantumBackend,
) {
  return QUANTUM_BACKENDS.find(
    (item) =>
      item.id === backend,
  );
}