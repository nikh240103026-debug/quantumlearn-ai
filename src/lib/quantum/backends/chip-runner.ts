import "server-only";

import type { PrimitiveOp } from "@/lib/quantum/types";
import type { ChipViewResult } from "@/lib/quantum/chips";

/*
 * Calls the Python service's POST /chip-view (quantum-api/chip_view.py):
 * fit a circuit onto a saved chip map and, if asked, simulate it with that
 * chip's error rates. Separate from python-runner.ts so /execute is untouched.
 */

export type ChipViewRequest = {
  chip: string;
  qubits: number;
  shots: number;
  circuit: PrimitiveOp[];
  run: boolean;
};

export type ChipFailureCode = "busy" | "not-available" | "starting" | "invalid" | "failed";

export class ChipViewFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: ChipFailureCode,
  ) {
    super(message);
  }
}

export const CHIP_MESSAGES = {
  notAvailable: "Not available yet. Please try again later.",
  busy: "The real-chip simulator is busy right now. Please try again in a moment.",
  starting: "The simulator is still starting (this can take up to 2 minutes). Please try again in a moment.",
  failed: "The real-chip view failed. Please try again.",
} as const;

// The sleeping engine can need up to about two minutes to start.
const REQUEST_TIMEOUT_MS = 150_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isCounts = (value: unknown) => Array.isArray(value) && value.every(isCount);
const isMetrics = (value: unknown) => isRecord(value) && isCount(value.depth) && isCount(value.twoQubitGates) && isCount(value.gates);
const isProbabilities = (value: unknown) =>
  Array.isArray(value) && value.every((p) => typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1 + 1e-9);

/** Checks the service's answer before it reaches the browser. */
export function isChipViewResult(value: unknown): value is ChipViewResult {
  if (!isRecord(value) || value.success !== true || typeof value.chip !== "string" || !isCount(value.qubits)) return false;

  const fit = value.fit;
  if (
    !isRecord(fit) ||
    !Array.isArray(fit.layout) ||
    !fit.layout.every((row) => isRecord(row) && isCount(row.qubit) && isCount(row.start) && isCount(row.end)) ||
    !isCounts(fit.activeQubits) ||
    !isCounts(fit.routingQubits) ||
    !Array.isArray(fit.connections) ||
    !fit.connections.every((pair) => isCounts(pair) && (pair as unknown[]).length === 2) ||
    !isCount(fit.swaps) ||
    !isMetrics(fit.before) ||
    !isMetrics(fit.after)
  ) {
    return false;
  }

  if (value.runSkipped !== null && typeof value.runSkipped !== "string") return false;
  if (value.run === null) return true;

  const run = value.run;
  return (
    isRecord(run) &&
    isCount(run.shots) &&
    isRecord(run.counts) &&
    Object.entries(run.counts).every(([key, count]) => /^[01]+$/.test(key) && isCount(count)) &&
    isProbabilities(run.probabilities) &&
    isProbabilities(run.idealProbabilities) &&
    typeof run.match === "number" &&
    run.match >= 0 &&
    run.match <= 100
  );
}

async function readJson(response: Response): Promise<unknown> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) throw new ChipViewFailure(CHIP_MESSAGES.failed, 502, "failed");

  const text = await response.text();
  if (text.length > MAX_RESPONSE_BYTES) throw new ChipViewFailure(CHIP_MESSAGES.failed, 502, "failed");

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function runChipView(request: ChipViewRequest): Promise<ChipViewResult> {
  const baseUrl = process.env.QUANTUM_API_URL;
  if (!baseUrl) throw new ChipViewFailure("Quantum execution service is not configured.", 500, "failed");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    // The API key stays on the server.
    if (process.env.QUANTUM_API_KEY) headers["x-api-key"] = process.env.QUANTUM_API_KEY;

    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/chip-view`, {
      method: "POST",
      headers,
      body: JSON.stringify(request),
      cache: "no-store",
      signal: controller.signal,
    });

    const payload = await readJson(response);
    const detail = isRecord(payload) && typeof payload.detail === "string" ? payload.detail : null;

    if (!response.ok) {
      // An older service without /chip-view.
      if (response.status === 404 || response.status === 405) {
        throw new ChipViewFailure(CHIP_MESSAGES.notAvailable, 503, "not-available");
      }
      // Our own "busy" answer carries a JSON detail; a 502/503 page while
      // the service wakes up does not.
      if (response.status === 503 && detail) throw new ChipViewFailure(CHIP_MESSAGES.busy, 503, "busy");
      if (response.status === 502 || response.status === 503 || response.status === 504) {
        throw new ChipViewFailure(CHIP_MESSAGES.starting, 503, "starting");
      }
      // The service's own validation messages are written for learners.
      if (response.status === 400 && detail) throw new ChipViewFailure(detail, 400, "invalid");

      console.error("Chip view request failed:", { status: response.status, chip: request.chip });
      throw new ChipViewFailure(CHIP_MESSAGES.failed, 502, "failed");
    }

    if (!isChipViewResult(payload)) {
      console.error("Chip view returned an invalid result shape.");
      throw new ChipViewFailure(CHIP_MESSAGES.failed, 502, "failed");
    }

    return payload;
  } catch (error) {
    if (error instanceof ChipViewFailure) throw error;
    if (error instanceof Error && error.name === "AbortError") throw new ChipViewFailure(CHIP_MESSAGES.starting, 504, "starting");
    console.error("Chip view request error:", error);
    throw new ChipViewFailure(CHIP_MESSAGES.failed, 502, "failed");
  } finally {
    clearTimeout(timer);
  }
}
