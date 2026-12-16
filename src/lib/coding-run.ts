/*
 * Client helper for POST /api/coding/execute, shared by the playground,
 * tutorials and assistant so they all read the response the same way.
 */

import { RUNNER_PAUSED_MESSAGE } from "@/lib/coding-engine";
import { recheckRunner } from "@/lib/use-runner-status";

/**
 * "error" means the learner's program failed. "paused" means our runner
 * could not run anything: show a notice, never an error.
 */
export type RunStatus = "success" | "error" | "paused" | "signed-out" | "offline" | "stopped";

export interface RunResult {
  status: RunStatus;
  output: string;
  error: string;
  /** Milliseconds, from the server when it reports it. */
  time: number;
}

export async function runPython(code: string, signal?: AbortSignal): Promise<RunResult> {
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);

  try {
    const response = await fetch("/api/coding/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, language: "python" }),
      signal,
    });

    const data = await response.json().catch(() => ({}));
    const time = typeof data?.executionTime === "number" ? data.executionTime : elapsed();
    const output = String(data?.output || data?.stdout || "");

    if (response.status === 401) {
      return { status: "signed-out", output: "", error: data?.error || "Authentication required.", time: 0 };
    }

    // Nothing ran: the runner is off, starting or busy (or the site is in maintenance).
    if (data?.unavailable === true || response.status >= 500) {
      recheckRunner();
      return { status: "paused", output: "", error: data?.error || RUNNER_PAUSED_MESSAGE, time: 0 };
    }

    // The API answers 200 with success:false when the program raises.
    if (!response.ok || data?.success === false) {
      return {
        status: "error",
        output,
        error: data?.error || data?.stderr || "Execution failed.",
        time,
      };
    }

    return { status: "success", output, error: data?.error || "", time };
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      return { status: "stopped", output: "", error: "", time: elapsed() };
    }

    return {
      status: "offline",
      output: "",
      error: "Could not reach the execution server. Check your connection and try again.",
      time: elapsed(),
    };
  }
}
