"use client";

import { useMemo, useState, type DragEvent, type MouseEvent } from "react";
import { Lock } from "lucide-react";

import type { CircuitDocument, CircuitGate } from "@/lib/quantum/types";
import { controlQubits, describeCondition, normalizeGate, openControlQubits, targetQubits } from "@/lib/quantum/circuit";
import { gateColor, shortLabel, displayName } from "@/lib/quantum/gates";
import { formatParam } from "@/lib/quantum/expr";
import type { QubitReport } from "@/lib/quantum/analysis";
import type { CircuitValidationIssue } from "@/lib/quantum/validation";

import { BlochSphere3D } from "./panels/BlochPanel";

import { buildOpFromTool, toolLabel, type Tool } from "./placement";
import type { Lab } from "./useLab";

export const CELL = 58;
export const ROW = 54;
const LABEL = 58;
const READOUT = 150;
const MINI_VIEW = { yaw: -0.6, pitch: 0.35 };
const HEADER = 26;

type DragPayload =
  | { kind: "tool"; tool: Tool }
  | { kind: "move"; ids: string[]; qubit: number; column: number };

export const DRAG_MIME = "application/x-quantumlearn";

export function setToolDrag(event: DragEvent, tool: Tool) {
  event.dataTransfer.setData(DRAG_MIME, JSON.stringify({ kind: "tool", tool } satisfies DragPayload));
  event.dataTransfer.effectAllowed = "copy";
}

type Props = {
  lab: Lab;
  tool: Tool | null;
  step: number | null;
  onStep: (column: number | null) => void;
  reports: QubitReport[];
  issues: CircuitValidationIssue[];
  onMessage: (message: string) => void;
  /** Short description of the last edit, for the status line and screen readers. */
  onAction?: (text: string) => void;
  /** Open the full Bloch view for a qubit. */
  onOpenBloch?: () => void;
};

const cx = (column: number) => LABEL + column * CELL + CELL / 2;
const cy = (qubit: number) => HEADER + qubit * ROW + ROW / 2;

export default function CircuitCanvas({ lab, tool, step, onStep, reports, issues, onMessage, onAction, onOpenBloch }: Props) {
  const { doc, selection, locked } = lab;
  const [hover, setHover] = useState<{ qubit: number; column: number } | null>(null);
  const [dragOver, setDragOver] = useState<{ qubit: number; column: number } | null>(null);

  const width = LABEL + doc.columns * CELL + READOUT;
  const height = HEADER + doc.qubits * ROW + 8;
  const errorIds = useMemo(() => new Set(issues.filter((i) => i.severity === "error").map((i) => i.gateId)), [issues]);

  const ghost = useMemo(() => {
    const at = dragOver ?? hover;
    if (!tool || !at) return null;
    const op = buildOpFromTool(tool, at.qubit, at.column, doc);
    return op ? { ...op, id: "ghost" } : null;
  }, [tool, hover, dragOver, doc]);

  function cellFromEvent(event: { clientX: number; clientY: number; currentTarget: Element }) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const column = Math.floor((x - LABEL) / CELL);
    const qubit = Math.floor((y - HEADER) / ROW);
    if (column < 0 || column >= doc.columns || qubit < 0 || qubit >= doc.qubits) return null;
    return { qubit, column };
  }

  function place(currentTool: Tool, qubit: number, column: number) {
    const op = buildOpFromTool(currentTool, qubit, column, doc);
    if (!op) {
      onMessage(`${toolLabel(currentTool, doc)} needs more qubits than the circuit has here.`);
      return;
    }
    const added = lab.addOp(op);
    if (!added) onMessage("That spot is taken. Drop it on a free column, or insert a column first.");
    else onAction?.(`${toolLabel(currentTool, doc)} placed on q${added.qubit}, column ${added.column + 1}.`);
  }

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    const cell = cellFromEvent(event);
    if (!cell) return;
    if (tool) place(tool, cell.qubit, cell.column);
    else lab.select([]);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(null);
    const cell = cellFromEvent(event);
    const raw = event.dataTransfer.getData(DRAG_MIME);
    if (!cell || !raw) return;

    let payload: DragPayload;
    try {
      payload = JSON.parse(raw) as DragPayload;
    } catch {
      return;
    }

    if (payload.kind === "tool") {
      place(payload.tool, cell.qubit, cell.column);
      return;
    }

    const moved = lab.moveOps(payload.ids, cell.qubit - payload.qubit, cell.column - payload.column);
    if (!moved) onMessage("Can't move there: it would overlap another gate or leave the circuit.");
    else onAction?.(`Moved ${payload.ids.length > 1 ? `${payload.ids.length} gates` : "gate"} to q${cell.qubit}, column ${cell.column + 1}.`);
  }

  function startMove(event: DragEvent, op: CircuitGate) {
    if (locked.has(op.id)) {
      event.preventDefault();
      return;
    }
    const ids = selection.includes(op.id) ? selection : [op.id];
    if (!selection.includes(op.id)) lab.select([op.id]);
    const payload: DragPayload = { kind: "move", ids, qubit: op.qubit, column: op.column };
    event.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "move";
    event.stopPropagation();
  }

  function selectOp(event: MouseEvent, op: CircuitGate) {
    event.stopPropagation();
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      lab.select(selection.includes(op.id) ? selection.filter((id) => id !== op.id) : [...selection, op.id]);
    } else {
      lab.select([op.id]);
    }
  }

  return (
    <div className="relative overflow-auto" style={{ maxHeight: "min(70vh, 760px)" }}>
      <div
        className="relative select-none"
        style={{ width, height, cursor: tool ? "copy" : "default" }}
        onClick={handleClick}
        onMouseMove={(event) => setHover(cellFromEvent(event))}
        onMouseLeave={() => setHover(null)}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(cellFromEvent(event));
        }}
        onDragLeave={() => setDragOver(null)}
        onDrop={handleDrop}
        role="application"
        aria-label="Circuit editor. Pick a gate from the palette, then click a wire to place it."
      >
        {/* Column header: click to step through the circuit */}
        {Array.from({ length: doc.columns }, (_, column) => {
          const active = step !== null && column <= step;
          return (
            <button
              key={`h${column}`}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onStep(step === column ? null : column);
              }}
              title={step === column ? "Show the whole circuit" : `Show the state after column ${column + 1}`}
              className={`absolute top-0 font-mono text-[10px] transition ${
                step === column ? "bg-blue-600 text-white" : active ? "bg-blue-500/15 text-blue-300" : "text-slate-500 hover:bg-white/5 hover:text-slate-300"
              }`}
              style={{ left: LABEL + column * CELL + 2, width: CELL - 4, height: HEADER - 6 }}
            >
              {column + 1}
            </button>
          );
        })}

        {/* Dim columns after the step marker */}
        {step !== null && step < doc.columns - 1 && (
          <div
            className="pointer-events-none absolute bg-[#050b14]/60"
            style={{ left: LABEL + (step + 1) * CELL, top: HEADER, width: (doc.columns - step - 1) * CELL, height: doc.qubits * ROW }}
          />
        )}

        {/* Wires and labels */}
        {Array.from({ length: doc.qubits }, (_, q) => {
          const report = reports[q];
          return (
            <div key={`w${q}`}>
              <div className="absolute flex items-center font-mono text-xs text-slate-400" style={{ left: 8, top: cy(q) - 10, height: 20 }}>
                q{q}
                <span className="ml-1 text-[10px] text-slate-600">|0⟩</span>
              </div>
              <div className="absolute bg-slate-600/70" style={{ left: LABEL - 6, top: cy(q), width: doc.columns * CELL + 12, height: 1 }} />
              {report && (
                <div
                  className="absolute flex items-center gap-2"
                  style={{ left: LABEL + doc.columns * CELL + 10, top: cy(q) - 22, height: 44 }}
                  title={`P(1) = ${(report.probabilityOne * 100).toFixed(1)}% · purity ${report.purity.toFixed(3)} · entropy ${report.entropy.toFixed(3)} bits`}
                >
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenBloch?.();
                    }}
                    className="shrink-0"
                    title={`q${q} Bloch vector (${report.bloch.x.toFixed(2)}, ${report.bloch.y.toFixed(2)}, ${report.bloch.z.toFixed(2)}). Click for the full view.`}
                    aria-label={`Open the Bloch sphere of qubit ${q}`}
                  >
                    <BlochSphere3D report={report} view={MINI_VIEW} size={44} compact />
                  </button>
                  <div className="flex h-5 w-2 flex-col justify-end bg-white/10">
                    <div className="w-full bg-blue-500" style={{ height: `${report.probabilityOne * 100}%` }} />
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{(report.probabilityOne * 100).toFixed(0)}%</span>
                  {report.entropy > 0.01 && (
                    <span className="font-mono text-[9px] text-violet-300" title="Entangled (or mixed): the qubit's own state is not pure">
                      S={report.entropy.toFixed(2)}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Hover cell */}
        {(dragOver ?? hover) && !ghost && tool && (
          <div
            className="pointer-events-none absolute bg-red-500/10"
            style={{ left: LABEL + (dragOver ?? hover)!.column * CELL, top: HEADER + (dragOver ?? hover)!.qubit * ROW, width: CELL, height: ROW }}
          />
        )}

        {/* Operations */}
        {doc.ops.map((op) => (
          <OperationView
            key={op.id}
            op={op}
            doc={doc}
            selected={selection.includes(op.id)}
            locked={locked.has(op.id)}
            invalid={errorIds.has(op.id)}
            onSelect={selectOp}
            onDragStart={startMove}
          />
        ))}

        {ghost && <OperationView op={ghost} doc={doc} ghost selected={false} locked={false} invalid={false} />}
      </div>
    </div>
  );
}

type ViewProps = {
  op: CircuitGate;
  doc: CircuitDocument;
  selected: boolean;
  locked: boolean;
  invalid: boolean;
  ghost?: boolean;
  onSelect?: (event: MouseEvent, op: CircuitGate) => void;
  onDragStart?: (event: DragEvent, op: CircuitGate) => void;
};

function OperationView({ op: raw, doc, selected, locked, invalid, ghost, onSelect, onDragStart }: ViewProps) {
  const op = normalizeGate(raw);
  const controls = controlQubits(op);
  const openControls = openControlQubits(op);
  const targets = targetQubits(op, doc.blocks);
  const all = [...controls, ...openControls, ...targets];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const x = cx(op.column);
  const color = gateColor(op.gate);
  const block = op.gate === "BLOCK" ? doc.blocks.find((b) => b.id === op.blockId) : undefined;
  const ring = selected ? "0 0 0 2px #60a5fa, 0 0 18px rgba(59,130,246,0.45)" : invalid ? "0 0 0 2px #f87171" : undefined;

  const interactive = !ghost;
  const common = {
    draggable: interactive && !locked,
    onDragStart: interactive ? (event: DragEvent) => onDragStart?.(event, raw) : undefined,
    onClick: interactive ? (event: MouseEvent) => onSelect?.(event, raw) : undefined,
    title: interactive ? `${block ? `${block.name}${op.inverse ? "†" : ""}` : displayName(op)}${op.condition ? ` if ${describeCondition(op.condition)}` : ""}${locked ? " (locked)" : ""}` : undefined,
  };

  const params = op.params?.length ? op.params.map(formatParam).join(", ") : "";
  const box = 40;

  return (
    <div className={ghost ? "pointer-events-none opacity-50" : ""}>
      {/* Vertical connector */}
      {hi > lo && op.gate !== "BLOCK" && (
        <div className="absolute" style={{ left: x - 1, top: cy(lo), width: 2, height: cy(hi) - cy(lo), background: color }} />
      )}
      {op.gate === "BLOCK" && controls.length > 0 && (
        <div className="absolute" style={{ left: x - 1, top: cy(lo), width: 2, height: cy(hi) - cy(lo), background: color }} />
      )}

      {/* Open controls (act on |0⟩) */}
      {openControls.map((q) => (
        <div
          key={`o${q}`}
          {...common}
          className={`absolute rounded-full ${interactive ? "cursor-pointer" : ""}`}
          style={{ left: x - 6, top: cy(q) - 6, width: 12, height: 12, background: "var(--ql-lab-wire-bg, #050b14)", boxShadow: ring ?? `inset 0 0 0 2px ${color}` }}
        />
      ))}

      {/* Controls */}
      {controls.map((q) => (
        <div
          key={`c${q}`}
          {...common}
          className={`absolute rounded-full ${interactive ? "cursor-pointer" : ""}`}
          style={{ left: x - 6, top: cy(q) - 6, width: 12, height: 12, background: color, boxShadow: ring }}
        />
      ))}

      {/* Targets */}
      {op.gate === "BLOCK" ? (
        <div
          {...common}
          className={`absolute flex flex-col items-center justify-center px-1 text-center ${interactive ? "cursor-pointer" : ""}`}
          style={{
            left: x - box / 2 - 4,
            top: cy(op.qubit) - box / 2,
            width: box + 8,
            height: (targets.length - 1) * ROW + box,
            background: `${color}26`,
            boxShadow: ring ?? `inset 0 0 0 1px ${color}66`,
          }}
        >
          <span className="text-[10px] font-bold leading-tight text-amber-200 [writing-mode:vertical-rl] sm:[writing-mode:horizontal-tb]">
            {block?.name ?? "?"}
            {op.inverse ? "†" : ""}
          </span>
        </div>
      ) : op.gate === "SWAP" ? (
        targets.map((q) => (
          <div key={`t${q}`} {...common} className={`absolute flex items-center justify-center text-lg font-bold ${interactive ? "cursor-pointer" : ""}`} style={{ left: x - 12, top: cy(q) - 12, width: 24, height: 24, color, boxShadow: ring }}>
            ×
          </div>
        ))
      ) : op.gate === "X" && controls.length > 0 ? (
        <div
          {...common}
          className={`absolute flex items-center justify-center rounded-full ${interactive ? "cursor-pointer" : ""}`}
          style={{ left: x - 14, top: cy(op.qubit) - 14, width: 28, height: 28, boxShadow: ring ?? `inset 0 0 0 2px ${color}`, background: "var(--ql-lab-wire-bg, #050b14)" }}
        >
          <span className="absolute" style={{ width: 2, height: 18, background: color }} />
          <span className="absolute" style={{ width: 18, height: 2, background: color }} />
        </div>
      ) : op.gate === "BARRIER" ? (
        <div {...common} className={`absolute ${interactive ? "cursor-pointer" : ""}`} style={{ left: x - 3, top: cy(op.qubit) - ROW / 2 + 2, width: 6, height: ROW - 4, background: "repeating-linear-gradient(180deg, #64748b 0 4px, transparent 4px 8px)", boxShadow: ring }} />
      ) : (
        targets.map((q, index) => (
          <div
            key={`t${q}`}
            {...common}
            className={`absolute flex flex-col items-center justify-center ${interactive ? "cursor-pointer" : ""}`}
            style={{ left: x - box / 2, top: cy(q) - box / 2, width: box, height: box, background: color, boxShadow: ring }}
          >
            {op.gate === "M" ? (
              <MeterIcon />
            ) : (
              <span className={`font-bold leading-none text-white ${shortLabel(op).length > 2 ? "text-[11px]" : "text-sm"}`}>
                {shortLabel(op)}
              </span>
            )}
            {params && index === 0 && (
              <span className="mt-0.5 max-w-[38px] truncate font-mono text-[8px] leading-none text-white/85">{params}</span>
            )}
          </div>
        ))
      )}

      {/* Classical condition badge */}
      {op.condition && (
        <div className="pointer-events-none absolute whitespace-nowrap bg-amber-500/20 px-1 font-mono text-[9px] text-amber-200" style={{ left: x - 28, top: cy(hi) + 21, width: 56, textAlign: "center" }}>
          {describeCondition(op.condition)}
        </div>
      )}

      {/* Measurement writes c[q] */}
      {op.gate === "M" && (
        <div className="pointer-events-none absolute font-mono text-[9px] text-slate-400" style={{ left: x - 16, top: cy(op.qubit) + 21, width: 32, textAlign: "center" }}>
          →c{op.qubit}
        </div>
      )}

      {locked && !ghost && (
        <Lock className="pointer-events-none absolute text-amber-300" size={10} style={{ left: x + 13, top: cy(lo) - 22 }} />
      )}
    </div>
  );
}

function MeterIcon() {
  return (
    <svg width="22" height="16" viewBox="0 0 22 16" aria-label="Measure">
      <path d="M2 14 A9 9 0 0 1 20 14" fill="none" stroke="white" strokeWidth="1.8" />
      <line x1="11" y1="14" x2="17" y2="5" stroke="white" strokeWidth="1.8" />
    </svg>
  );
}
