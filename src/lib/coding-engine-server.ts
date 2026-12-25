import "server-only";

import {
  classifyEngineResponse,
  classifyHealth,
  unavailable,
  type EngineOutcome,
  type RunnerStatus,
} from "@/lib/coding-engine";

// The sleeping service needs up to about two minutes to start.
const RUN_TIMEOUT_MS = 150_000;
// Long enough to reach a warm service; a sleeping one starts waking anyway.
const HEALTH_TIMEOUT_MS = 6_000;
const HEALTH_CACHE_MS = 15_000;
// Shorter while it wakes, so pages hear quickly that it is ready.
const STARTING_CACHE_MS = 3_000;

function engineUrl(path: string): string | null {
  const base = process.env.QUANTUM_API_URL;
  return base ? `${base.replace(/\/+$/, "")}${path}` : null;
}

/** Runs a program on the Python engine and says what happened. Never throws. */
export async function runOnEngine(code: string): Promise<EngineOutcome> {
  const url = engineUrl("/execute-code");
  if (!url) {
    console.error("QUANTUM_API_URL is not configured.");
    return unavailable("paused");
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.QUANTUM_API_KEY) headers["x-api-key"] = process.env.QUANTUM_API_KEY;

  const signal = AbortSignal.timeout(RUN_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ code }),
      cache: "no-store",
      signal,
    });
    const body = await response.json().catch(() => null);
    const outcome = classifyEngineResponse(response.status, body);

    if (outcome.kind === "unavailable") {
      console.error(`Code runner unavailable (${outcome.reason}): HTTP ${response.status}.`);
    }
    return outcome;
  } catch (error) {
    if (signal.aborted) return unavailable("starting");
    console.error("Code runner request failed:", error);
    return unavailable("paused");
  }
}

let cached: { at: number; status: RunnerStatus } | null = null;

/**
 * Asks the engine's /health. Calling it also wakes a sleeping service, so
 * pages call it when they open. Cached briefly so it cannot be used to
 * load the engine.
 */
export async function getRunnerStatus(): Promise<RunnerStatus> {
  const keep = cached?.status.engine === "starting" ? STARTING_CACHE_MS : HEALTH_CACHE_MS;
  if (cached && Date.now() - cached.at < keep) return cached.status;

  const url = engineUrl("/health");
  let status: RunnerStatus;

  if (!url) {
    status = { engine: "ready", codeExecution: "paused" };
  } else {
    try {
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
      status = classifyHealth(response.ok ? await response.json().catch(() => null) : null);
    } catch {
      status = classifyHealth(null);
    }
  }

  cached = { at: Date.now(), status };
  return status;
}
