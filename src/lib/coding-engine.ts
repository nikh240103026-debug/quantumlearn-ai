/*
 * Reading answers from the Python engine's /execute-code and /health.
 *
 * The point of this file is one distinction: "the learner's program has a
 * problem" versus "our runner could not run anything". Only the first is
 * ever shown as an error or counted against an answer.
 *
 * No server imports here: the browser uses the messages and types too.
 */

export const RUNNER_PAUSED_MESSAGE =
  "Running code is paused right now. Your code is still here; try again later.";

export const RUNNER_STARTING_MESSAGE =
  "The code runner is still starting. Your code is still here; try again in a minute.";

export const RUNNER_BUSY_MESSAGE =
  "The code runner is busy. Your code is still here; try again in a moment.";

/** Why nothing ran. None of these say anything about the learner's code. */
export type UnavailableReason = "paused" | "starting" | "busy";

export type EngineOutcome =
  /** The program ran. `success` is false when it raised or timed out. */
  | { kind: "ran"; success: boolean; output: string; error: string; executionTime: number }
  /** The engine refused the program before running it (e.g. a blocked import). */
  | { kind: "rejected"; error: string; status: number }
  /** Nothing ran, and it is not the learner's fault. */
  | { kind: "unavailable"; reason: UnavailableReason; message: string };

export function unavailable(reason: UnavailableReason): EngineOutcome {
  const message =
    reason === "starting" ? RUNNER_STARTING_MESSAGE : reason === "busy" ? RUNNER_BUSY_MESSAGE : RUNNER_PAUSED_MESSAGE;
  return { kind: "unavailable", reason, message };
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Sorts one HTTP answer from POST /execute-code.
 *
 * `body` is the parsed JSON, or null when the answer was not JSON (a
 * gateway page while the service restarts, for example).
 */
export function classifyEngineResponse(status: number, body: unknown): EngineOutcome {
  const data = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const detail = text(data?.error) || text(data?.detail);

  if (status === 429 || (status === 503 && /busy/i.test(detail))) return unavailable("busy");

  // Our key was refused, the service is down, or it has no sandbox: all ours.
  if (status >= 500 || status === 401 || status === 403 || status === 404) return unavailable("paused");

  if (!data) return unavailable("paused");

  if (status >= 400) {
    return { kind: "rejected", status, error: detail || "This program could not be run." };
  }

  if (typeof data.success !== "boolean") return unavailable("paused");

  return {
    kind: "ran",
    success: data.success,
    output: text(data.output),
    error: text(data.error),
    executionTime: typeof data.executionTime === "number" ? data.executionTime : 0,
  };
}

/** What a page needs to know before it offers a Run button. */
export type RunnerStatus = {
  /** Is the Python service answering? "starting" while it wakes from sleep. */
  engine: "ready" | "starting";
  /** Can it run learners' code? "unknown" until the service answers. */
  codeExecution: "ready" | "paused" | "unknown";
};

/** Sorts the engine's GET /health answer. `body` is null if it did not answer. */
export function classifyHealth(body: unknown): RunnerStatus {
  const data = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!data) return { engine: "starting", codeExecution: "unknown" };

  const mode = text(data.codeExecution);
  if (mode === "docker" || mode === "process" || mode === "unsandboxed") {
    return { engine: "ready", codeExecution: "ready" };
  }
  if (mode === "disabled") return { engine: "ready", codeExecution: "paused" };

  // "checking" (the sandbox self-test is still running) or an older engine.
  return { engine: "ready", codeExecution: "unknown" };
}
