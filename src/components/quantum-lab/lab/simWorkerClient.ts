"use client";

import type { NoiseModel, PrimitiveOp } from "@/lib/quantum/types";
import { sampleCounts, simulate, type EngineResult } from "@/lib/quantum/engine";

type Reply = { id: number; ok: true; result: EngineResult; counts?: Record<string, number> } | { id: number; ok: false; error: string };

let worker: Worker | null = null;
let failed = false;
let nextId = 1;
const pending = new Map<number, (reply: Reply) => void>();

function getWorker(): Worker | null {
  if (failed || typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<Reply>) => {
      const resolve = pending.get(event.data.id);
      pending.delete(event.data.id);
      resolve?.(event.data);
    };
    worker.onerror = () => {
      failed = true;
      worker?.terminate();
      worker = null;
      // Fail every waiting call so callers fall back to the main thread.
      for (const [id, resolve] of pending) resolve({ id, ok: false, error: "worker-crashed" });
      pending.clear();
    };
    return worker;
  } catch {
    failed = true;
    return null;
  }
}

/** Heavy enough that running it on the main thread would stutter the editor. */
export function isHeavy(qubits: number, ops: number, noisy: boolean): boolean {
  return qubits >= 9 || ops > 1500 || (noisy && qubits > 5);
}

/**
 * Simulate in the background worker (falls back to the main thread if
 * workers are unavailable). Optionally also samples counts.
 */
export async function simulateInBackground(
  qubits: number,
  ops: PrimitiveOp[],
  noise: NoiseModel | null,
  shots?: number,
  readout = 0,
): Promise<{ result: EngineResult; counts?: Record<string, number> }> {
  const w = getWorker();

  if (w) {
    const id = nextId++;
    const reply = await new Promise<Reply>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, qubits, ops, noise, shots, readout });
    });
    if (reply.ok) return { result: reply.result, counts: reply.counts };
    if (reply.error !== "worker-crashed") throw new Error(reply.error);
  }

  const result = simulate(qubits, ops, { noise });
  return { result, counts: shots ? sampleCounts(result.probabilities, qubits, shots, readout) : undefined };
}
