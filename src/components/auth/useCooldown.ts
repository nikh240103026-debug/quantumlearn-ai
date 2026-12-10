"use client";

import { useEffect, useState } from "react";

/** Seconds left before an action (e.g. "resend email") may run again. */
export function useCooldown(initial = 0): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(initial);

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  return [left, setLeft];
}
