"use client";

import { useEffect, useSyncExternalStore } from "react";

import type { RunnerStatus } from "@/lib/coding-engine";

/*
 * One shared answer to "is the Python engine awake, and can it run code?"
 * for every component on the page. The first component to mount asks
 * /api/coding/status, which also wakes the sleeping engine; while it is
 * still starting we ask again every few seconds, then stop.
 */

const RETRY_MS = 10_000;
const MAX_TRIES = 18; // about three minutes

let status: RunnerStatus | null = null;
let tries = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight = false;
const listeners = new Set<() => void>();

function settled(value: RunnerStatus | null) {
  return value !== null && value.engine === "ready" && value.codeExecution !== "unknown";
}

async function check() {
  if (inFlight) return;
  inFlight = true;
  tries += 1;

  try {
    const response = await fetch("/api/coding/status", { cache: "no-store" });
    // Signed out (401): there is nothing to wake and nothing to show.
    if (response.status === 401) {
      tries = MAX_TRIES;
      return;
    }
    if (response.ok) {
      status = (await response.json()) as RunnerStatus;
      listeners.forEach((listener) => listener());
    }
  } catch {
    // Offline or blocked: the run itself will explain.
  } finally {
    inFlight = false;
    if (!settled(status) && tries < MAX_TRIES && listeners.size > 0) {
      timer = setTimeout(() => void check(), RETRY_MS);
    }
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

/** Ask again now, e.g. after a run came back "paused". */
export function recheckRunner() {
  if (timer) clearTimeout(timer);
  timer = null;
  tries = 0;
  void check();
}

export function useRunnerStatus() {
  const current = useSyncExternalStore(
    subscribe,
    () => status,
    () => null,
  );

  useEffect(() => {
    if (!settled(status) && !timer && !inFlight) {
      tries = 0;
      void check();
    }
  }, []);

  return {
    /** The engine says it cannot run learners' code at the moment. */
    paused: current?.codeExecution === "paused",
    /** The engine is asleep and waking up. */
    starting: current?.engine === "starting",
  };
}
