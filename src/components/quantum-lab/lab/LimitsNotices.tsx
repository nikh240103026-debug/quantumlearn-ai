"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Info, OctagonAlert, ShieldCheck, X } from "lucide-react";

import { LIMIT_TABLE, PRECAUTIONS, type LabNotice } from "@/lib/quantum/limits";

const WELCOME_KEY = "quantumlearn.lab.precautions.v1";

const TONE = {
  limit: { box: "bg-red-500/10", text: "text-red-100", icon: OctagonAlert, iconColor: "text-red-300" },
  warning: { box: "bg-amber-500/10", text: "text-amber-100", icon: AlertTriangle, iconColor: "text-amber-300" },
  tip: { box: "bg-blue-500/10", text: "text-blue-100", icon: Info, iconColor: "text-blue-300" },
} as const;

/** Notices for limits the learner is reaching right now. Limits can't be dismissed while they apply. */
export function NoticeStrip({ notices, offline }: { notices: LabNotice[]; offline: boolean }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const all: LabNotice[] = [
    ...(offline
      ? [{ id: "offline", tone: "warning" as const, title: "You're offline", body: "The QuantumLearn Simulator keeps working on this page, but cloud engines, saving to your account, challenges sync and the AI tutor need an internet connection." }]
      : []),
    ...notices,
  ];
  const visible = all.filter((n) => n.tone === "limit" || !dismissed.includes(n.id));

  if (!visible.length) return null;

  return (
    <div className="space-y-1.5 px-2 pt-2" aria-live="polite">
      {visible.map((notice) => {
        const tone = TONE[notice.tone];
        const Icon = tone.icon;
        return (
          <div key={notice.id} className={`flex items-start gap-3 px-3 py-2.5 ${tone.box}`} role={notice.tone === "limit" ? "alert" : "status"}>
            <Icon size={15} className={`mt-0.5 shrink-0 ${tone.iconColor}`} />
            <p className={`min-w-0 flex-1 text-xs leading-5 ${tone.text}`}>
              <span className="font-semibold">{notice.title}.</span> <span className="opacity-90">{notice.body}</span>
            </p>
            {notice.tone !== "limit" && (
              <button type="button" onClick={() => setDismissed((list) => [...list, notice.id])} className="shrink-0 p-0.5 text-slate-400 hover:text-white" aria-label={`Dismiss: ${notice.title}`}>
                <X size={13} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** First-visit precautions. Returns true while the card is showing. */
export function useFirstVisit() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(WELCOME_KEY)) setShow(true);
    } catch {
      setShow(true);
    }
  }, []);

  const dismiss = () => {
    setShow(false);
    try {
      window.localStorage.setItem(WELCOME_KEY, new Date().toISOString());
    } catch {
      // Shown again next time; harmless.
    }
  };

  return { show, dismiss };
}

export function PrecautionsCard({ onDismiss, onShowLimits }: { onDismiss: () => void; onShowLimits: () => void }) {
  return (
    <div className="mx-2 mt-2 bg-[#0f1a2b] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-emerald-300" />
          <h2 className="text-sm font-semibold text-white">Before you start</h2>
        </div>
        <button type="button" onClick={onDismiss} className="p-1 text-slate-400 hover:text-white" aria-label="Dismiss">
          <X size={15} />
        </button>
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-2.5 md:grid-cols-2">
        {PRECAUTIONS.slice(0, 4).map((item) => (
          <li key={item.title} className="text-xs leading-5 text-slate-300">
            <span className="font-semibold text-white">{item.title}.</span> {item.body}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onDismiss} className="bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500">
          Got it
        </button>
        <button type="button" onClick={onShowLimits} className="bg-[#13213a] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1a2c4c]">
          See all limits & tips
        </button>
      </div>
    </div>
  );
}

export function LimitsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Limits and tips">
      <div className="flex max-h-full w-full max-w-4xl flex-col bg-[#0a1220] sm:max-h-[88vh]">
        <div className="flex items-center justify-between bg-[#0f1a2b] px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Good to know</p>
            <h2 className="text-lg font-semibold text-white">Limits & tips</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Precautions</p>
          <ul className="mt-2 grid gap-1.5 md:grid-cols-2">
            {PRECAUTIONS.map((item) => (
              <li key={item.title} className="bg-[#0f1a2b] p-3 text-xs leading-5 text-slate-300">
                <span className="block font-semibold text-white">{item.title}</span>
                {item.body}
              </li>
            ))}
          </ul>

          <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Limits</p>
          <div className="mt-2 space-y-1.5">
            {LIMIT_TABLE.map((row) => (
              <div key={row.limit} className="grid gap-2 bg-[#0f1a2b] p-3 text-xs leading-5 sm:grid-cols-[180px_1fr]">
                <div>
                  <p className="font-semibold text-white">{row.limit}</p>
                  <p className="font-mono text-[11px] text-blue-200">{row.value}</p>
                </div>
                <div className="text-slate-400">
                  <p><span className="text-slate-300">Why: </span>{row.why}</p>
                  <p className="mt-1"><span className="text-slate-300">What to do: </span>{row.workaround}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Track the browser's online state. */
export function useOnline() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return online;
}
