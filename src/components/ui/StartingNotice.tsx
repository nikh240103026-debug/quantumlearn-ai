"use client";

import { useEffect, useState } from "react";

import { RUNNER_PAUSED_MESSAGE } from "@/lib/coding-engine";
import { useRunnerStatus } from "@/lib/use-runner-status";

/*
 * The simulator sleeps when nobody uses it and can need up to two minutes
 * to start. Opening a page that uses it wakes it early (useRunnerStatus
 * asks /api/coding/status); a slow run explains the wait and counts it.
 */
export function StartingNotice({ running }: { running: boolean }) {
  useRunnerStatus();

  return <div role="status">{running && <SlowMessage />}</div>;
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function SlowMessage() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return seconds >= 5 ? (
    <p className="p-4 text-sm leading-6 text-amber-200">
      Starting the simulator. This can take up to 2 minutes. Please keep this page open.{" "}
      <span className="tabular-nums text-amber-200/70" aria-hidden="true">
        Waiting {clock(seconds)}
      </span>
    </p>
  ) : null;
}

/** Shown instead of an error when our code runner is off or unreachable. */
export function RunnerPausedNotice({ message = RUNNER_PAUSED_MESSAGE, className = "" }: { message?: string; className?: string }) {
  return (
    <p role="status" className={`rounded-xl bg-amber-400/[.09] px-4 py-3 font-sans text-[13px] leading-6 text-amber-100 ${className}`}>
      {message}
    </p>
  );
}
