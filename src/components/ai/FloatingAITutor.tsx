"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageCircle, X, Sparkles, ArrowRight } from "lucide-react";

export default function FloatingAITutor() {
  const router = useRouter();
  const pathname = usePathname();

  const [open, setOpen] = useState(false);

  // The dedicated AI Tutor page already provides the full tutor interface.
  // Avoid showing the launcher there.
  // On the watch page it would cover the notes.
  // The coding workspaces have their own assistant, and the launcher
  // would cover the editor's status bar and the assistant's Send button.
  // Sign-in pages stay focused on the form.
  if (
    pathname === "/ai-tutor" ||
    /^\/(login|signup|forgot-password|reset-password|two-factor|sso)(\/|$)/.test(pathname ?? "") ||
    /^\/videos\/[^/]+\/[^/]+/.test(pathname ?? "") ||
    /^\/coding(\/(tutorials|challenges|assistant)(\/.*)?)?$/.test(pathname ?? "")
  ) {
    return null;
  }

  function openTutor() {
    const source = pathname || "/";

    // Go straight away. The activity log is sent on the side and may fail
    // or be slow without holding up the tutor.
    router.push(`/ai-tutor?source=${encodeURIComponent(source)}`);
    setOpen(false);

    try {
      void fetch("/api/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Lets the request finish after this page is gone.
        keepalive: true,
        body: JSON.stringify({
          activityType: "tutor_opened",
          sourcePage: source,
          description: "User opened the global AI Tutor.",
          metadata: { source: "floating_launcher", pathname: source },
        }),
      }).catch(() => {});
    } catch {
      // Logging must never stop the tutor from opening.
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-[60] [body:has([aria-modal=true])_&]:hidden">
      {/* Expanded launcher */}
      {open && (
        <div className="mb-3 w-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="border-b border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Sparkles size={19} />
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    QuantumLearn AI
                  </p>
                  <p className="text-xs text-slate-500">
                    Your personal quantum tutor
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Tutor launcher"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="p-4">
            <p className="text-sm leading-5 text-slate-600">
              Need help understanding a quantum concept, solving a
              problem, or deciding what to learn next?
            </p>

            <button
              type="button"
              onClick={openTutor}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Open AI Tutor
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Floating button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Tutor"
          className="group flex items-center gap-2 rounded-full bg-slate-950 px-4 py-3 text-sm font-semibold text-white shadow-xl ring-1 ring-slate-900/10 transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-2xl"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
            <MessageCircle size={17} />
          </span>

          <span className="hidden sm:inline">AI Tutor</span>
        </button>
      )}
    </div>
  );
}
