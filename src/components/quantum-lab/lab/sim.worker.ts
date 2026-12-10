/// <reference lib="webworker" />
/**
 * Runs simulations off the main thread so large circuits never freeze
 * the editor. Messages: { id, qubits, ops, noise, shots?, readout? }.
 */

import { sampleCounts, simulate } from "@/lib/quantum/engine";
import type { NoiseModel, PrimitiveOp } from "@/lib/quantum/types";

type Request = {
  id: number;
  qubits: number;
  ops: PrimitiveOp[];
  noise: NoiseModel | null;
  shots?: number;
  readout?: number;
};

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, qubits, ops, noise, shots, readout } = event.data;

  try {
    const result = simulate(qubits, ops, { noise });
    const counts = shots ? sampleCounts(result.probabilities, qubits, shots, readout ?? 0) : undefined;
    const transfer: Transferable[] = [];
    for (const branch of result.branches) transfer.push(branch.re.buffer, branch.im.buffer);
    (self as unknown as Worker).postMessage({ id, ok: true, result, counts }, transfer);
  } catch (error) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: error instanceof Error ? error.message : "Simulation failed." });
  }
};
