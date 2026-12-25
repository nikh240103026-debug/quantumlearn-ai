"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";

import { recheckRunner, useRunnerStatus } from "@/lib/use-runner-status";

// It usually wakes in about a minute; after three we stop asking.
const SLOW_SECONDS = 80;
const GIVE_UP_SECONDS = 200;

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** In the Coding header, only while the code server is waking from sleep. */
export function ServerNotice() {
  const { since, awake } = useRunnerStatus();

  return (
    <div role="status">
      {since !== null ? (
        <Waking key={since} since={since} />
      ) : awake ? (
        <p className="flex items-center gap-2.5 bg-emerald-400/[.1] px-4 py-2 text-[13px] leading-5 text-emerald-100 sm:px-6">
          <Check size={14} className="shrink-0" aria-hidden />
          The code server is awake. You can run your code now.
        </p>
      ) : null}
    </div>
  );
}

function Waking({ since }: { since: number }) {
  const [now, setNow] = useState(since);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const gaveUp = seconds >= GIVE_UP_SECONDS;

  return (
    <div className="flex items-center gap-2.5 bg-amber-400/[.1] px-4 py-2 text-[13px] leading-5 text-amber-100 sm:px-6">
      {!gaveUp && <Loader2 size={14} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />}
      <p className="min-w-0 flex-1">
        {gaveUp ? (
          "The code server isn't answering right now. You can keep writing, and try again in a few minutes."
        ) : seconds >= SLOW_SECONDS ? (
          "Still waking up. It's taking longer than usual, but it should be ready within 2 to 3 minutes. You can keep writing."
        ) : (
          <>
            <strong className="font-semibold">The code server is waking up.</strong> It sleeps when nobody is using it, and is
            usually ready in about 1 minute. You can keep writing. If you press Run now, your program starts when it&apos;s awake.
          </>
        )}
      </p>
      {gaveUp ? (
        <button type="button" onClick={recheckRunner} className="shrink-0 rounded-lg bg-white/[.1] px-3 py-1 font-semibold transition hover:bg-white/[.16]">
          Check again
        </button>
      ) : (
        <span className="shrink-0 tabular-nums text-amber-100/70" aria-hidden="true">{clock(seconds)}</span>
      )}
    </div>
  );
}
