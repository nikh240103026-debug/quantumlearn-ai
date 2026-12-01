"use client";

import { useEffect, useState } from "react";

import { primary, Problem, secondary } from "@/components/ui/Plain";
import { callApi } from "@/components/ui/useApi";
import { sessionPhase } from "@/lib/live-classes";

export type LiveSession = { id: string; title: string; starts_at: string; minutes: number; recording_url: string | null };

export function LiveClasses({ sessions }: { sessions: LiveSession[] }) {
  const [now, setNow] = useState(() => Date.now());
  const [problem, setProblem] = useState("");
  const [ready, setReady] = useState<{ id: string; url: string } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const shown = sessions.filter((s) => s.recording_url || sessionPhase(s.starts_at, s.minutes, now) !== "ended");
  if (!shown.length) return null;

  async function join(id: string) {
    setProblem("");
    try {
      const { url } = await callApi<{ url: string }>(`/api/sessions/${id}`, "POST");
      // A second press opens it: browsers block windows opened after a wait.
      setReady({ id, url });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to join.");
    }
  }

  return (
    <div className="mt-5">
      <h3 className="text-sm font-semibold">Live classes</h3>
      <Problem>{problem}</Problem>
      <ul className="mt-3 space-y-2">
        {shown.map((session) => {
          const phase = sessionPhase(session.starts_at, session.minutes, now);
          return (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/[.04] px-4 py-3 text-sm">
              <span>
                {session.title}
                <span className="block text-xs text-white/65">{new Date(session.starts_at).toLocaleString()} · {session.minutes} min</span>
              </span>
              <span className="flex flex-wrap gap-2">
                {phase === "upcoming" && <a href={`/api/sessions/${session.id}`} className={secondary}>Add to calendar</a>}
                {phase === "open" && (ready?.id === session.id ? (
                  <a href={ready.url} target="_blank" rel="noopener noreferrer" className={primary}>Open meeting</a>
                ) : (
                  <button type="button" className={primary} onClick={() => void join(session.id)}>Join</button>
                ))}
                {phase === "ended" && session.recording_url && (
                  <a href={session.recording_url} target="_blank" rel="noopener noreferrer" className={secondary}>Watch recording</a>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-white/65">Your teacher sees that you joined. The meeting opens on another site.</p>
    </div>
  );
}
