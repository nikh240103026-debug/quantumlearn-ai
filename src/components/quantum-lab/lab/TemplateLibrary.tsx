"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import { QUANTUM_TEMPLATES, TEMPLATE_CATEGORIES, type QuantumTemplate, type TemplateCategory } from "@/lib/quantum/templates";

type Props = {
  open: boolean;
  onClose: () => void;
  onLoad: (template: QuantumTemplate) => void;
};

const LEVEL_TONE: Record<QuantumTemplate["level"], string> = {
  Beginner: "bg-emerald-500/15 text-emerald-200",
  Intermediate: "bg-blue-500/15 text-blue-200",
  Advanced: "bg-violet-500/15 text-violet-200",
};

export default function TemplateLibrary({ open, onClose, onLoad }: Props) {
  const [category, setCategory] = useState<TemplateCategory | "All">("All");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return QUANTUM_TEMPLATES.filter(
      (t) =>
        (category === "All" || t.category === category) &&
        (!q || `${t.name} ${t.description} ${t.concepts.join(" ")}`.toLowerCase().includes(q)),
    );
  }, [category, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/70 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Algorithm library">
      <div className="flex max-h-full w-full max-w-5xl flex-col bg-[#0a1220] sm:max-h-[86vh]">
        <div className="flex items-center justify-between gap-3 bg-[#0f1a2b] px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Library</p>
            <h2 className="text-lg font-semibold text-white">Algorithms & protocols</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-white" aria-label="Close library">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search: grover, teleport, error correction…"
              aria-label="Search templates"
              className="w-full bg-[#13213a] py-2 pl-8 pr-2 text-xs text-white outline-none placeholder:text-slate-500"
              autoFocus
            />
          </div>
        </div>
        <div className="flex gap-1 overflow-x-auto px-5 pt-3">
          {(["All", ...TEMPLATE_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`shrink-0 px-3 py-1.5 text-[11px] font-semibold ${category === c ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-300 hover:bg-[#1a2c4c]"}`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto p-5 md:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                onLoad(t);
                onClose();
              }}
              className="flex flex-col bg-[#0f1a2b] p-4 text-left transition hover:bg-[#13213a]"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">{t.name}</h3>
                <span className={`shrink-0 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${LEVEL_TONE[t.level]}`}>{t.level}</span>
              </div>
              <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">{t.category} · {t.qubits} qubit{t.qubits > 1 ? "s" : ""}</p>
              <p className="mt-2 text-xs leading-5 text-slate-400">{t.description}</p>
              <p className="mt-2 text-[11px] leading-4 text-blue-200/80">Look for: {t.observe}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                {t.concepts.map((concept) => (
                  <span key={concept} className="bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">{concept}</span>
                ))}
              </div>
            </button>
          ))}
          {list.length === 0 && <p className="text-xs text-slate-500">No templates match.</p>}
        </div>
      </div>
    </div>
  );
}
