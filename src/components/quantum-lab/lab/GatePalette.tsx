"use client";

import { useMemo, useState } from "react";
import { Search, Trash2, X as Close } from "lucide-react";

import { CATEGORY_COLORS, PALETTE, gateColor, type PalettePreset } from "@/lib/quantum/gates";
import { builtinBlock } from "@/lib/quantum/circuit";

import { setToolDrag } from "./CircuitCanvas";
import type { Tool } from "./placement";
import type { Lab } from "./useLab";

type Props = {
  lab: Lab;
  tool: Tool | null;
  onTool: (tool: Tool | null) => void;
  allowed?: string[];
  onMessage: (message: string) => void;
};

const SECTIONS: PalettePreset["section"][] = ["Single qubit", "Rotations", "Multi-qubit", "Controlled", "Measurement & control"];

export default function GatePalette({ lab, tool, onTool, allowed, onMessage }: Props) {
  const { doc } = lab;
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState<{ title: string; description: string } | null>(null);
  const [blockSize, setBlockSize] = useState<number | null>(null);
  const [marked, setMarked] = useState("");
  const size = Math.min(blockSize ?? doc.qubits, doc.qubits);

  const presets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PALETTE.filter(
      (preset) =>
        (!allowed || allowed.includes(preset.key)) &&
        (!q || `${preset.key} ${preset.label} ${preset.title} ${preset.description}`.toLowerCase().includes(q)),
    );
  }, [query, allowed]);

  function armPreset(preset: PalettePreset) {
    const active = tool?.kind === "preset" && tool.key === preset.key;
    onTool(active ? null : { kind: "preset", key: preset.key });
    setInfo({ title: preset.title, description: preset.description });
  }

  function createBuiltin(kind: "qft" | "grover-diffuser" | "phase-oracle") {
    let block;
    if (kind === "phase-oracle") {
      const list = marked.split(/[\s,]+/).map((m) => m.trim()).filter(Boolean);
      if (!list.length || list.some((m) => m.length !== size || /[^01]/.test(m))) {
        onMessage(`Enter marked bitstrings of length ${size}, e.g. ${"1".padStart(size, "0")}.`);
        return;
      }
      block = builtinBlock("phase-oracle", size, list);
    } else {
      block = builtinBlock(kind, size);
    }
    lab.addBlock(block);
    onTool({ kind: "block", blockId: block.id });
    setInfo({ title: block.name, description: `${block.description ?? ""} Click a wire to place it.` });
  }

  const blocksAllowed = !allowed || allowed.includes("BLOCK");

  return (
    <div className="flex h-full flex-col">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search gates"
          aria-label="Search gates"
          className="w-full bg-[#0f1a2b] py-2 pl-8 pr-2 text-xs text-white outline-none placeholder:text-slate-500 focus:bg-[#13213a]"
        />
      </div>

      {tool && (
        <button
          type="button"
          onClick={() => onTool(null)}
          className="mb-3 flex items-center justify-between bg-blue-600/20 px-2.5 py-1.5 text-left text-[11px] text-blue-200 hover:bg-blue-600/30"
        >
          <span>Placing — click a wire. Esc to stop.</span>
          <Close size={12} />
        </button>
      )}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {SECTIONS.map((section) => {
          const items = presets.filter((preset) => preset.section === section);
          if (!items.length) return null;
          return (
            <div key={section}>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{section}</p>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-4">
                {items.map((preset) => {
                  const active = tool?.kind === "preset" && tool.key === preset.key;
                  const color = gateColor(preset.gate);
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      draggable
                      onDragStart={(event) => setToolDrag(event, { kind: "preset", key: preset.key })}
                      onClick={() => armPreset(preset)}
                      onMouseEnter={() => setInfo({ title: preset.title, description: preset.description })}
                      title={`${preset.title}: ${preset.description}`}
                      aria-pressed={active}
                      className={`flex h-10 items-center justify-center text-[11px] font-bold text-white transition ${active ? "ring-2 ring-blue-300" : "hover:brightness-125"}`}
                      style={{ background: preset.controls ? `linear-gradient(135deg, ${CATEGORY_COLORS.control}55, ${color})` : color }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {blocksAllowed && !query && (
          <div>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Blocks</p>
            <div className="mb-2 flex items-center gap-2 text-[11px] text-slate-400">
              <span>Size</span>
              <select
                value={size}
                onChange={(event) => setBlockSize(Number(event.target.value))}
                className="bg-[#0f1a2b] px-2 py-1 text-white outline-none"
                aria-label="Block size in qubits"
              >
                {Array.from({ length: doc.qubits }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n} qubit{n > 1 ? "s" : ""}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => createBuiltin("qft")} className="bg-amber-600/80 px-2 py-2 text-[11px] font-semibold text-white hover:bg-amber-500">
                QFT{size}
              </button>
              <button type="button" onClick={() => createBuiltin("grover-diffuser")} className="bg-amber-600/80 px-2 py-2 text-[11px] font-semibold text-white hover:bg-amber-500">
                Diffuser{size}
              </button>
            </div>
            <div className="mt-1.5 flex gap-1.5">
              <input
                value={marked}
                onChange={(event) => setMarked(event.target.value)}
                placeholder={`marked, e.g. ${"1".padStart(size, "0")}`}
                aria-label="Marked bitstrings for the phase oracle"
                className="min-w-0 flex-1 bg-[#0f1a2b] px-2 py-1.5 font-mono text-[11px] text-white outline-none placeholder:text-slate-600"
              />
              <button type="button" onClick={() => createBuiltin("phase-oracle")} className="bg-amber-600/80 px-2 text-[11px] font-semibold text-white hover:bg-amber-500">
                Oracle
              </button>
            </div>

            {doc.blocks.length > 0 && (
              <div className="mt-3 space-y-1">
                {doc.blocks.map((block) => {
                  const active = tool?.kind === "block" && tool.blockId === block.id;
                  return (
                    <div key={block.id} className={`flex items-center gap-1 ${active ? "bg-amber-500/25" : "bg-[#0f1a2b]"}`}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(event) => setToolDrag(event, { kind: "block", blockId: block.id })}
                        onClick={() => {
                          onTool(active ? null : { kind: "block", blockId: block.id });
                          setInfo({ title: block.name, description: block.description ?? `${block.size}-qubit block.` });
                        }}
                        className="flex min-w-0 flex-1 items-center justify-between px-2 py-1.5 text-left text-[11px] text-amber-100 hover:bg-white/5"
                      >
                        <span className="truncate font-semibold">{block.name}</span>
                        <span className="font-mono text-[10px] text-slate-500">{block.size}q</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => lab.removeBlock(block.id)}
                        title="Delete this block and its instances"
                        aria-label={`Delete block ${block.name}`}
                        className="px-1.5 py-1.5 text-slate-500 hover:text-red-300"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-2 text-[10px] leading-4 text-slate-500">
              Make your own: Shift+click gates on the canvas, then “Make block” in the inspector.
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 min-h-[86px] bg-[#0f1a2b] p-3">
        {info ? (
          <>
            <p className="text-xs font-semibold text-white">{info.title}</p>
            <p className="mt-1 text-[11px] leading-4 text-slate-400">{info.description}</p>
          </>
        ) : (
          <p className="text-[11px] leading-4 text-slate-500">
            Drag a gate onto a wire, or click a gate and then click the wire. Hover a gate to learn what it does.
          </p>
        )}
      </div>
    </div>
  );
}

