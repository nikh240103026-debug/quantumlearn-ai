"use client";

import { useEffect, useSyncExternalStore } from "react";

import type { RunnerStatus } from "@/lib/coding-engine";

/*
 * One shared answer to "is the Python engine awake, and can it run code?"
 * for every component on the page. The first component to mount asks
 * /api/coding/status, which also wakes the sleeping engine; while it is
 * still starting we ask again every few seconds, then stop. Coming back to
 * a page left open for a while asks again, as the engine may have slept.
 */

const RETRY_MS = 5_000;
const MAX_TRIES = 20; // over three minutes: a sleeping engine takes 6 s to say nothing
const AWAKE_MS = 6_000;
const STALE_MS = 10 * 60_000;

type Store = {
  status: RunnerStatus | null;
  /** When we first saw the engine asleep, while it is still waking up. */
  since: number | null;
  /** It has just woken up. */
  awake: boolean;
};

const EMPTY: Store = { status: null, since: null, awake: false };

let store = EMPTY;
let tries = 0;
let checkedAt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let awakeTimer: ReturnType<typeof setTimeout> | undefined;
let inFlight = false;
const listeners = new Set<() => void>();

function set(next: Store) {
  store = next;
  listeners.forEach((listener) => listener());
}

function answered(status: RunnerStatus) {
  if (status.engine === "starting") {
    set({ status, since: store.since ?? Date.now(), awake: false });
    return;
  }
  const woke = store.since !== null;
  set({ status, since: null, awake: woke || store.awake });
  if (woke) {
    clearTimeout(awakeTimer);
    awakeTimer = setTimeout(() => set({ ...store, awake: false }), AWAKE_MS);
  }
}

function settled(value: RunnerStatus | null) {
  return value !== null && value.engine === "ready" && value.codeExecution !== "unknown";
}

async function check() {
  if (inFlight) return;
  inFlight = true;
  tries += 1;
  checkedAt = Date.now();

  try {
    const response = await fetch("/api/coding/status", { cache: "no-store" });
    // Signed out (401): there is nothing to wake and nothing to show.
    if (response.status === 401) {
      tries = MAX_TRIES;
      return;
    }
    if (response.ok) answered((await response.json()) as RunnerStatus);
  } catch {
    // Offline or blocked: the run itself will explain.
  } finally {
    inFlight = false;
    if (!settled(store.status) && tries < MAX_TRIES && listeners.size > 0) {
      timer = setTimeout(() => {
        timer = null;
        void check();
      }, RETRY_MS);
    }
  }
}

function onVisible() {
  if (document.visibilityState === "visible" && Date.now() - checkedAt > STALE_MS) recheckRunner();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) document.addEventListener("visibilitychange", onVisible);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    document.removeEventListener("visibilitychange", onVisible);
    if (timer) clearTimeout(timer);
    timer = null;
  };
}

/** Ask again now, e.g. after a run came back "paused". */
export function recheckRunner() {
  if (timer) clearTimeout(timer);
  timer = null;
  tries = 0;
  // Count the wait from now.
  if (store.since !== null) set({ ...store, since: Date.now() });
  void check();
}

export function useRunnerStatus() {
  const current = useSyncExternalStore(
    subscribe,
    () => store,
    () => EMPTY,
  );

  useEffect(() => {
    if (!timer && !inFlight && (!settled(store.status) || Date.now() - checkedAt > STALE_MS)) {
      tries = 0;
      void check();
    }
  }, []);

  return {
    /** The engine says it cannot run learners' code at the moment. */
    paused: current.status?.codeExecution === "paused",
    /** The engine is asleep and waking up. */
    starting: current.status?.engine === "starting",
    /** When the waiting began (ms), or null when it isn't waking up. */
    since: current.since,
    /** True for a few seconds after it woke up. */
    awake: current.awake,
  };
}
