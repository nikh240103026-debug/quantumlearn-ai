"use client";

import { Check, CheckCircle2, CircleSlash, Copy, Eraser, Loader2, XCircle } from "lucide-react";
import { useState } from "react";
import { RunnerPausedNotice, StartingNotice } from "@/components/ui/StartingNotice";
import type { RunResult } from "@/lib/coding-run";
import { useRunnerStatus } from "@/lib/use-runner-status";
import { IconButton, SignInNotice } from "./CodingShell";

/** Status line + output of the last run. Shared by every coding page. */
export function OutputConsole({
  running,
  result,
  onClear,
  empty = "Run your program to see its output here.",
  extra,
  className = "",
  style,
}: {
  running: boolean;
  result: RunResult | null;
  onClear?: () => void;
  empty?: React.ReactNode;
  /** Shown under a failed run, e.g. "Ask the assistant". */
  extra?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [copied, setCopied] = useState(false);
  const runner = useRunnerStatus();
  const text =
    result && result.status !== "signed-out" && result.status !== "paused"
      ? [result.output, result.error].filter(Boolean).join("\n\n")
      : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section aria-label="Output" style={style} className={`flex min-h-0 flex-col bg-[#070b14] ${className}`}>
      <div className="relative flex h-10 shrink-0 items-center gap-3 px-4">
        {running && <span aria-hidden="true" className="qc-running-line absolute inset-x-0 top-0 h-[2px]" />}
        <span className="text-[12px] font-semibold text-slate-300">Output</span>
        <Status running={running} result={result} />
        <div className="ml-auto flex items-center gap-0.5">
          {result && !running && text && (
            <IconButton label={copied ? "Copied" : "Copy output"} onClick={() => void copy()}>
              {copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
            </IconButton>
          )}
          {onClear && result && !running && result.status !== "signed-out" && (
            <IconButton label="Clear output" onClick={onClear}>
              <Eraser size={14} />
            </IconButton>
          )}
        </div>
      </div>

      <StartingNotice running={running} />

      <div className="min-h-0 flex-1 overflow-auto px-4 pb-4 font-mono text-[12.5px] leading-6" aria-live="polite">
        {running ? (
          <p className="flex items-center gap-2 text-slate-400">
            <Loader2 size={14} className="animate-spin text-indigo-300" />
            Running on the quantum simulator…
          </p>
        ) : !result ? (
          runner.paused ? (
            <RunnerPausedNotice />
          ) : (
            <div className="font-sans text-[13px] leading-6 text-slate-500">{empty}</div>
          )
        ) : result.status === "signed-out" ? (
          <div className="font-sans">
            <SignInNotice />
          </div>
        ) : result.status === "paused" ? (
          <RunnerPausedNotice message={result.error} />
        ) : result.status === "stopped" ? (
          <p className="font-sans text-[13px] text-slate-400">
            Stopped waiting for this run. Your code is unchanged; run it again whenever you like.
          </p>
        ) : (
          <>
            {result.output && <pre className="whitespace-pre-wrap break-words text-slate-200">{result.output}</pre>}
            {result.error && (
              <pre
                className={`whitespace-pre-wrap break-words rounded-lg bg-red-500/[.08] px-3 py-2 text-red-200 ${
                  result.output ? "mt-3" : ""
                }`}
              >
                {result.error}
              </pre>
            )}
            {!result.output && !result.error && (
              <p className="font-sans text-[13px] text-slate-400">
                Finished without printing anything. Add <code className="text-slate-300">print(...)</code> to see results.
              </p>
            )}
            {result.status !== "success" && extra && <div className="mt-3 font-sans">{extra}</div>}
          </>
        )}
      </div>
    </section>
  );
}

function Status({ running, result }: { running: boolean; result: RunResult | null }) {
  if (running) {
    return <span className="text-[11.5px] text-indigo-300">Running</span>;
  }
  if (!result || result.status === "signed-out") return null;

  const time = result.time > 0 ? `${result.time.toLocaleString()} ms` : "";

  if (result.status === "success") {
    return (
      <span className="flex items-center gap-1.5 text-[11.5px] text-emerald-300">
        <CheckCircle2 size={13} /> Finished{time && <span className="text-slate-500">· {time}</span>}
      </span>
    );
  }
  if (result.status === "stopped") {
    return (
      <span className="flex items-center gap-1.5 text-[11.5px] text-slate-400">
        <CircleSlash size={13} /> Stopped
      </span>
    );
  }
  if (result.status === "paused") {
    return (
      <span className="flex items-center gap-1.5 text-[11.5px] text-amber-200">
        <CircleSlash size={13} /> Not run
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-[11.5px] text-red-300">
      <XCircle size={13} /> {result.status === "offline" ? "Not sent" : "Failed"}
      {time && result.status === "error" && <span className="text-slate-500">· {time}</span>}
    </span>
  );
}
