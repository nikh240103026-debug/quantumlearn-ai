/**
 * Every limit of the Quantum Lab in one place, with the reason behind it,
 * and the notices shown to learners when they reach one.
 */

import type { CircuitDocument, PrimitiveOp } from "./types";
import type { QuantumBackend } from "./backends/types";
import { MAX_COLUMNS, MAX_FLAT_OPERATIONS, MAX_QUBITS } from "./circuit";
import { MAX_DENSITY_QUBITS, noiseIsActive } from "./engine";
import { MAX_EXACT_QUBITS, MAX_UNITARY_QUBITS } from "./analysis";

/** Live noisy view (density matrix on every edit) stays exact up to this size. */
export const LIVE_NOISE_QUBITS = 6;
export const MAX_SHOTS = 100_000;
export const LARGE_CIRCUIT_QUBITS = 10;
export const REMOTE_TIMEOUT_SECONDS = 120;
export const MAX_SAVED_CIRCUITS = 200;
export const MAX_FILE_MB = 1;
export const MAX_MEASUREMENT_BRANCHES = 1024;

export const CLOUD_BACKENDS_WITH_NOISE: QuantumBackend[] = ["qiskit-aer", "cirq", "pennylane"];

/**
 * Rough largest noisy circuits Cirq / PennyLane finish within the server's
 * time budget (measured; the server refuses larger ones up front).
 */
export const DENSITY_GATE_BUDGET: Record<number, number> = { 8: 300, 9: 115, 10: 35, 11: 5, 12: 0 };

export type LimitRow = { limit: string; value: string; why: string; workaround: string };

/** Shown in the "Limits & tips" dialog. */
export const LIMIT_TABLE: LimitRow[] = [
  {
    limit: "Qubits",
    value: `${MAX_QUBITS}`,
    why: `A simulator stores 2ⁿ complex amplitudes: ${MAX_QUBITS} qubits are ${(2 ** MAX_QUBITS).toLocaleString()} numbers, and every extra qubit doubles memory and time.`,
    workaround: "Export to Qiskit (Code tab) and run larger circuits on your own machine or real hardware.",
  },
  {
    limit: "Circuit length",
    value: `${MAX_COLUMNS} columns, ${MAX_FLAT_OPERATIONS.toLocaleString()} operations after blocks are expanded`,
    why: "Keeps the editor responsive and requests to the cloud engines small.",
    workaround: "Use blocks for repeated parts; Compact removes empty columns.",
  },
  {
    limit: "Exact noisy simulation",
    value: `${MAX_DENSITY_QUBITS} qubits (live view: ${LIVE_NOISE_QUBITS})`,
    why: `Noise needs a density matrix with 4ⁿ entries: ${MAX_DENSITY_QUBITS} qubits are already ${(4 ** MAX_DENSITY_QUBITS).toLocaleString()}.`,
    workaround: `Above ${MAX_DENSITY_QUBITS} qubits the QuantumLearn Simulator estimates noisy results from 256 random trajectories; Qiskit Aer gives exact ones.`,
  },
  {
    limit: "Noise on cloud engines",
    value: "Qiskit Aer (up to 12 qubits); Cirq and PennyLane (comfortable up to 8 qubits)",
    why: "qBraid's cloud simulator only runs ideal circuits. Cirq and PennyLane simulate noise with full density matrices, which grow 4× per qubit, so large noisy circuits would take minutes.",
    workaround: "Use Qiskit Aer for noisy circuits above 8 qubits; turn noise off for qBraid.",
  },
  {
    limit: "Mid-circuit measurement, reset, classical conditions",
    value: "All engines except qBraid",
    why: "qBraid's QIR simulator only measures at the end of the circuit.",
    workaround: "Use another engine, or move measurements to the end (deferred measurement).",
  },
  {
    limit: "Exactly tracked measurement branches",
    value: `${MAX_MEASUREMENT_BRANCHES.toLocaleString()}`,
    why: "Each mid-circuit measurement can double the number of possible histories.",
    workaround: "Beyond this the simulator samples histories, and results are marked “estimated”.",
  },
  {
    limit: "Unitary matrix and exact eigenvalues",
    value: `${MAX_UNITARY_QUBITS} qubits (${2 ** MAX_UNITARY_QUBITS}×${2 ** MAX_UNITARY_QUBITS} matrix)`,
    why: "Larger matrices can't be shown or diagonalised quickly in a browser.",
    workaround: "Step to a smaller sub-circuit, or use the Observables tab.",
  },
  {
    limit: "Shots per run",
    value: MAX_SHOTS.toLocaleString(),
    why: `Cloud runs time out after ${REMOTE_TIMEOUT_SECONDS} seconds.`,
    workaround: "Fewer shots are usually enough: the error shrinks like 1/√shots.",
  },
  {
    limit: "Saved circuits per account",
    value: `${MAX_SAVED_CIRCUITS}`,
    why: "Fair use of storage.",
    workaround: "Download circuits as JSON or QASM files; they never expire.",
  },
  {
    limit: "Files you open",
    value: `${MAX_FILE_MB} MB, ${MAX_QUBITS} qubits`,
    why: "Larger files are almost always not circuits.",
    workaround: "Import the QASM of just the part you need.",
  },
];

/** Shown once when someone opens the lab (and any time from “Limits & tips”). */
export const PRECAUTIONS: Array<{ title: string; body: string }> = [
  {
    title: "Your work is saved in this browser only",
    body: "The lab autosaves as you go, but only on this device and browser. Clearing browsing data or using a private window loses it. Use Files → Save to account or Download to keep a copy.",
  },
  {
    title: "Two ways to run, both online",
    body: "The QuantumLearn Simulator runs inside this web page: instant, and no account needed. Qiskit Aer, Cirq, PennyLane and qBraid run on our servers: sign in first, and the first run after a quiet period can take up to a minute while the server starts.",
  },
  {
    title: "These are simulations",
    body: "Results come from exact simulation of an ideal quantum computer (or one with the noise model you choose), not from real quantum hardware.",
  },
  {
    title: "Heavy circuits run on your device",
    body: `Circuits near ${MAX_QUBITS} qubits, noisy runs and the optimiser use your computer or phone. They can be slow on older devices and use battery; keep the tab open until they finish.`,
  },
  {
    title: "Bit order",
    body: "Qubit 0 is the leftmost bit in every result here. Qiskit prints qubit 0 on the right, so its bitstrings look reversed.",
  },
  {
    title: "Share links contain the whole circuit",
    body: "Anyone with a share link can open a copy of your circuit. Don't put private information in circuit names.",
  },
  {
    title: "Check the AI tutor",
    body: "The tutor sees your circuit and results, but its answers can be wrong. Verify them in the lab.",
  },
];

export type LabNotice = {
  id: string;
  tone: "limit" | "warning" | "tip";
  title: string;
  body: string;
};

export type NoticeContext = {
  doc: CircuitDocument;
  flat: PrimitiveOp[] | null;
  backend: QuantumBackend;
  shots: number;
};

function isDynamic(flat: PrimitiveOp[]): { midMeasure: boolean; reset: boolean; condition: boolean; measurements: number } {
  const measured = new Set<number>();
  let midMeasure = false;
  let reset = false;
  let condition = false;
  let measurements = 0;

  for (const op of flat) {
    if (op.gate === "M") {
      measurements++;
      measured.add(op.qubit);
      continue;
    }
    if (op.gate === "RESET") reset = true;
    if (op.condition) condition = true;
    const touched = [op.qubit, ...(op.controls ?? []), ...(op.target2 !== undefined ? [op.target2] : [])];
    if (touched.some((q) => measured.has(q))) midMeasure = true;
  }

  return { midMeasure, reset, condition, measurements };
}

/** Notices for the current state of the lab, most important first. */
export function labNotices({ doc, flat, backend, shots }: NoticeContext): LabNotice[] {
  const notices: LabNotice[] = [];
  const noise = noiseIsActive(doc.noise);
  const cloud = backend !== "local";
  const dynamic = flat ? isDynamic(flat) : null;

  if (noise && backend === "qbraid") {
    notices.push({
      id: "qbraid-noise",
      tone: "limit",
      title: "qBraid can't simulate noise",
      body: "Its cloud simulator only runs ideal circuits. Turn noise off, or run on the QuantumLearn Simulator, Qiskit Aer, Cirq or PennyLane.",
    });
  }

  if (backend === "qbraid" && dynamic && (dynamic.midMeasure || dynamic.reset || dynamic.condition)) {
    notices.push({
      id: "qbraid-dynamic",
      tone: "limit",
      title: "qBraid can't run this circuit",
      body: "It has a measurement in the middle, a reset or a classically controlled gate, and qBraid only measures at the end. Pick another engine.",
    });
  }

  if (doc.qubits >= MAX_QUBITS) {
    notices.push({
      id: "max-qubits",
      tone: "limit",
      title: `${MAX_QUBITS} qubits is the maximum`,
      body: `Each extra qubit doubles the memory a simulator needs (${MAX_QUBITS} qubits = ${(2 ** MAX_QUBITS).toLocaleString()} amplitudes). For bigger circuits, export the code and run it in Qiskit.`,
    });
  } else if (doc.qubits >= LARGE_CIRCUIT_QUBITS) {
    notices.push({
      id: "large-circuit",
      tone: "warning",
      title: "Large circuit",
      body: "Every edit re-simulates the circuit on your device. On phones or older laptops the page may react slowly; the cloud engines don't have this problem.",
    });
  }

  if (noise && doc.qubits > LIVE_NOISE_QUBITS) {
    notices.push({
      id: "live-noise",
      tone: "tip",
      title: "Live view is noise-free",
      body: `Above ${LIVE_NOISE_QUBITS} qubits the panels below show the ideal circuit so editing stays fast. Press Run to see the noisy results.`,
    });
  }

  if (noise && (backend === "cirq" || backend === "pennylane") && doc.qubits >= 8) {
    const budget = DENSITY_GATE_BUDGET[doc.qubits] ?? 0;
    const gates = flat ? flat.filter((op) => op.gate !== "M" && op.gate !== "RESET" && op.gate !== "BARRIER").length : 0;
    const name = backend === "cirq" ? "Cirq" : "PennyLane";
    if (gates > budget) {
      notices.push({
        id: "density-noise-limit",
        tone: "limit",
        title: `Too large for noisy ${name}`,
        body: `With noise, ${name} handles about ${budget} gate${budget === 1 ? "" : "s"} at ${doc.qubits} qubits; this circuit has ${gates}. Run it on Qiskit Aer, or use fewer qubits.`,
      });
    } else {
      notices.push({
        id: "density-noise-slow",
        tone: "warning",
        title: `Noisy ${name} gets slow at this size`,
        body: `${doc.qubits} qubits with noise is close to ${name}'s limit (about ${budget} gates). Qiskit Aer is much faster for large noisy circuits.`,
      });
    }
  }

  if (noise && backend === "local" && doc.qubits > MAX_DENSITY_QUBITS) {
    notices.push({
      id: "trajectory-noise",
      tone: "warning",
      title: "Noisy results will be estimates",
      body: `Exact noisy simulation in the browser stops at ${MAX_DENSITY_QUBITS} qubits. This run averages 256 random trajectories; for exact numbers, run on Qiskit Aer.`,
    });
  }

  if (flat && flat.length > MAX_FLAT_OPERATIONS * 0.8) {
    notices.push({
      id: "ops-limit",
      tone: "warning",
      title: "Close to the operation limit",
      body: `After expanding blocks the circuit has ${flat.length.toLocaleString()} of ${MAX_FLAT_OPERATIONS.toLocaleString()} allowed operations.`,
    });
  }

  if (doc.columns >= MAX_COLUMNS - 5) {
    notices.push({
      id: "columns-limit",
      tone: "warning",
      title: "Close to the column limit",
      body: `The circuit can have at most ${MAX_COLUMNS} columns. Compact it, or group repeated parts into a block.`,
    });
  }

  if (dynamic && dynamic.measurements >= 10) {
    notices.push({
      id: "many-branches",
      tone: "tip",
      title: "Many mid-circuit measurements",
      body: `Each measurement can split the simulation into more possible histories. Up to ${MAX_MEASUREMENT_BRANCHES} are tracked exactly; beyond that results are estimated and marked as such.`,
    });
  }

  if (cloud) {
    notices.push({
      id: "cloud-engine",
      tone: "tip",
      title: "Cloud engine",
      body: "Needs you to be signed in and online. The first run after a quiet period can take up to a minute while the server starts.",
    });
  }

  if (cloud && shots >= MAX_SHOTS && doc.qubits >= 8) {
    notices.push({
      id: "slow-run",
      tone: "warning",
      title: "This run may be slow",
      body: `${shots.toLocaleString()} shots on ${doc.qubits} qubits${noise ? " with noise" : ""} can take a while, and cloud runs stop after ${REMOTE_TIMEOUT_SECONDS} seconds. Try 10,000 shots first.`,
    });
  }

  return notices;
}
