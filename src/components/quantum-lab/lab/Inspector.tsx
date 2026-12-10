"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Boxes, Copy, Lock, PencilRuler, Trash2, Ungroup } from "lucide-react";

import type { CircuitGate } from "@/lib/quantum/types";
import { GATE_INFO, displayName, type PrimitiveGate } from "@/lib/quantum/gates";
import { conditionBits, controlQubits, createGateId, normalizeGate, openControlQubits, shiftOperation, targetQubits } from "@/lib/quantum/circuit";
import { IDENTITY2, IDENTITY4 } from "@/lib/quantum/gates";
import MatrixEditor from "./MatrixEditor";
import { evaluateExpression, expressionSymbols, formatAngle } from "@/lib/quantum/expr";
import type { CircuitMetrics } from "@/lib/quantum/circuit";

import type { Lab } from "./useLab";

type Props = {
  lab: Lab;
  metrics: CircuitMetrics | null;
  onMessage: (message: string) => void;
  /** Open a block's contents as its own circuit for editing. */
  onEditBlock?: (blockId: string) => void;
};

const chip = (active: boolean, disabled = false) =>
  `min-w-[34px] px-2 py-1 font-mono text-[11px] transition ${
    disabled ? "cursor-not-allowed bg-white/5 text-slate-600" : active ? "bg-blue-600 text-white" : "bg-[#13213a] text-slate-300 hover:bg-[#1a2c4c]"
  }`;

export default function Inspector({ lab, metrics, onMessage, onEditBlock }: Props) {
  const { doc, selection, locked } = lab;
  const selected = doc.ops.filter((op) => selection.includes(op.id));

  if (selected.length === 0) return <CircuitSummary lab={lab} metrics={metrics} />;
  if (selected.length > 1) return <MultiSelection lab={lab} count={selected.length} onMessage={onMessage} />;

  return <SingleOp key={selected[0].id} lab={lab} op={normalizeGate(selected[0])} isLocked={locked.has(selected[0].id)} onMessage={onMessage} onEditBlock={onEditBlock} />;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{title}</p>
      {children}
    </div>
  );
}

function SingleOp({ lab, op, isLocked, onMessage, onEditBlock }: { lab: Lab; op: CircuitGate; isLocked: boolean; onMessage: (m: string) => void; onEditBlock?: (blockId: string) => void }) {
  const { doc } = lab;
  const block = op.gate === "BLOCK" ? doc.blocks.find((b) => b.id === op.blockId) : undefined;
  const info = op.gate !== "BLOCK" ? GATE_INFO[op.gate as PrimitiveGate] : undefined;
  const controls = controlQubits(op);
  const openControls = openControlQubits(op);
  const targets = targetQubits(op, doc.blocks);
  const controllable = op.gate === "BLOCK" || Boolean(info?.unitary);

  const update = (patch: Partial<CircuitGate>) => {
    const error = lab.updateOp(op.id, patch);
    if (error) onMessage(error);
  };

  // Cycle a qubit: not a control → control (●, needs |1⟩) → open control (○, needs |0⟩) → not a control.
  const cycleControl = (q: number) => {
    let closed = controls.filter((c) => c !== q);
    let open = openControls.filter((c) => c !== q);
    if (controls.includes(q)) open = [...open, q].sort((a, b) => a - b);
    else if (!openControls.includes(q)) closed = [...closed, q].sort((a, b) => a - b);
    update({ controls: closed.length ? closed : undefined, negControls: open.length ? open : undefined });
  };

  const move = (dq: number, dc: number) => {
    if (!lab.moveOps([op.id], dq, dc)) onMessage("Can't move there.");
  };

  const expand = () => {
    if (!block) return;
    const inner = (op.inverse ? [] : block.ops).map((inner) => {
      const shifted = shiftOperation(normalizeGate(inner), inner.qubit + op.qubit, inner.column + op.column);
      return {
        ...shifted,
        id: createGateId(),
        controls: [...(op.controls ?? []), ...(shifted.controls ?? [])].length ? [...(op.controls ?? []), ...(shifted.controls ?? [])] : undefined,
      };
    });
    if (op.inverse) {
      onMessage("Expand works on non-inverted blocks. Untick Inverse first.");
      return;
    }
    const width = Math.max(...block.ops.map((o) => o.column)) + 1;
    // Make room: shift everything after this column right by width−1.
    const shiftedOps = doc.ops
      .filter((other) => other.id !== op.id)
      .map((other) => (other.column > op.column ? { ...other, column: other.column + width - 1 } : other));
    lab.commit({ ...doc, ops: [...shiftedOps, ...inner], columns: doc.columns + width - 1 });
    lab.select(inner.map((o) => o.id));
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Selected gate</p>
          <h3 className="mt-1 text-base font-semibold text-white">
            {block ? `${block.name}${op.inverse ? "†" : ""}` : displayName(op)}
          </h3>
        </div>
        {isLocked && (
          <span className="flex items-center gap-1 bg-amber-500/15 px-2 py-1 text-[10px] text-amber-200">
            <Lock size={10} /> Locked
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xs leading-5 text-slate-400">{block?.description ?? info?.description}</p>

      <p className="mt-3 font-mono text-[11px] text-slate-500">
        column {op.column + 1} · {controls.length ? `controls ${controls.map((q) => `q${q}`).join(" ")} · ` : ""}
        {openControls.length ? `open controls ${openControls.map((q) => `q${q}`).join(" ")} · ` : ""}
        target{targets.length > 1 ? "s" : ""} {targets.map((q) => `q${q}`).join(" ")}
      </p>

      {isLocked ? (
        <p className="mt-4 text-xs text-amber-200/80">This gate is part of the challenge setup.</p>
      ) : (
        <>
          {info && info.params.length > 0 && (
            <Section title="Angles">
              <div className="space-y-3">
                {info.params.map((name, index) => (
                  <AngleInput
                    key={name}
                    label={name}
                    value={op.params?.[index] ?? info.defaultParams?.[index] ?? 0}
                    symbols={doc.params}
                    onChange={(value) => {
                      const params = [...(op.params ?? info.defaultParams ?? info.params.map(() => 0))];
                      params[index] = value;
                      update({ params });
                    }}
                    onAddSymbol={(symbol) => lab.setParam(symbol, 0.5)}
                  />
                ))}
              </div>
            </Section>
          )}

          {info?.targets === 2 && (
            <Section title="Second target">
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: doc.qubits }, (_, q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={q === op.qubit || controls.includes(q)}
                    onClick={() => update({ target2: q })}
                    className={chip(op.target2 === q, q === op.qubit || controls.includes(q))}
                  >
                    q{q}
                  </button>
                ))}
              </div>
            </Section>
          )}

          {(op.gate === "MATRIX" || op.gate === "MATRIX2") && (
            <Section title={op.gate === "MATRIX" ? "Matrix (2×2)" : "Matrix (4×4, upper qubit first)"}>
              <MatrixEditor
                size={op.gate === "MATRIX" ? 2 : 4}
                value={op.matrix ?? (op.gate === "MATRIX" ? IDENTITY2 : IDENTITY4)}
                onChange={(matrix) => update({ matrix })}
              />
            </Section>
          )}

          {op.gate === "M" && (
            <Section title="Measurement basis">
              <div className="flex gap-1">
                {([undefined, "X", "Y"] as const).map((basis) => (
                  <button key={basis ?? "Z"} type="button" onClick={() => update({ basis })} className={chip(op.basis === basis)}>
                    {basis ?? "Z"}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] leading-4 text-slate-500">
                Z is the computational basis. X and Y rotate the qubit, measure, and rotate back, so it is left in the measured eigenstate.
              </p>
            </Section>
          )}

          {controllable && (
            <Section title="Controls">
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: doc.qubits }, (_, q) => {
                  const disabled = targets.includes(q);
                  const closed = controls.includes(q);
                  const open = openControls.includes(q);
                  return (
                    <button
                      key={q}
                      type="button"
                      disabled={disabled}
                      onClick={() => cycleControl(q)}
                      title={closed ? "Control: acts when this qubit is |1⟩. Click for an open control." : open ? "Open control: acts when this qubit is |0⟩. Click to remove." : "Click to make this qubit a control."}
                      className={`${chip(closed, disabled)} ${open ? "!bg-violet-600/70 !text-white" : ""}`}
                    >
                      {closed ? "● " : open ? "○ " : ""}q{q}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[10px] leading-4 text-slate-500">
                Click a qubit to cycle: ● control (needs |1⟩) → ○ open control (needs |0⟩) → none. One ● on X is a CNOT, two make a Toffoli.
              </p>
            </Section>
          )}

          {op.gate === "BLOCK" && (
            <Section title="Block">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={Boolean(op.inverse)} onChange={(event) => update({ inverse: event.target.checked || undefined })} className="accent-blue-500" />
                Inverse (dagger) — e.g. QFT†
              </label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" onClick={expand} className="flex items-center gap-1.5 bg-[#13213a] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-[#1a2c4c]">
                  <Ungroup size={12} /> Expand into gates
                </button>
                {onEditBlock && op.blockId && (
                  <button type="button" onClick={() => onEditBlock(op.blockId!)} className="flex items-center gap-1.5 bg-amber-600/80 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-500">
                    <PencilRuler size={12} /> Edit block contents
                  </button>
                )}
              </div>
              {block && (
                <p className="mt-2 font-mono text-[10px] text-slate-500">{block.ops.length} operations · {block.size} qubits</p>
              )}
            </Section>
          )}

          {op.gate !== "BARRIER" && op.gate !== "BLOCK" && (
            <Section title="Classical control">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(op.condition)}
                  onChange={(event) => update({ condition: event.target.checked ? { qubit: 0, value: 1 } : undefined })}
                  className="accent-blue-500"
                />
                Apply only if a measured bit has a value
              </label>
              {op.condition && <ConditionEditor condition={op.condition} qubits={doc.qubits} onChange={(condition) => update({ condition })} />}
              <p className="mt-1.5 text-[10px] leading-4 text-slate-500">Bit c[q] holds the last result of an M gate on q (0 before any measurement).</p>
            </Section>
          )}

          <Section title="Move">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => move(0, -1)} className={chip(false)} aria-label="Move left"><ArrowLeft size={13} /></button>
              <button type="button" onClick={() => move(0, 1)} className={chip(false)} aria-label="Move right"><ArrowRight size={13} /></button>
              <button type="button" onClick={() => move(-1, 0)} className={chip(false)} aria-label="Move up"><ArrowUp size={13} /></button>
              <button type="button" onClick={() => move(1, 0)} className={chip(false)} aria-label="Move down"><ArrowDown size={13} /></button>
            </div>
          </Section>

          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => lab.duplicateOps([op.id])} className="flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
              <Copy size={13} /> Duplicate
            </button>
            <button type="button" onClick={() => lab.removeOps([op.id])} className="flex items-center gap-1.5 bg-red-500/15 px-3 py-2 text-xs text-red-200 hover:bg-red-500/25">
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Pick one or more classical bits and the value they must have. */
function ConditionEditor({
  condition,
  qubits,
  onChange,
}: {
  condition: NonNullable<CircuitGate["condition"]>;
  qubits: number;
  onChange: (condition: NonNullable<CircuitGate["condition"]>) => void;
}) {
  const bits = conditionBits(condition);
  const valueText = condition.value.toString(2).padStart(bits.length, "0");
  const [text, setText] = useState(valueText);
  useEffect(() => setText(valueText), [valueText]);

  const setBits = (next: number[]) => {
    if (!next.length) return;
    const value = Math.min(condition.value, 2 ** next.length - 1);
    onChange(next.length === 1 ? { qubit: next[0], value } : { qubits: next, value });
  };

  return (
    <div className="mt-2 space-y-2 text-xs text-slate-300">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1">bits</span>
        {Array.from({ length: qubits }, (_, q) => (
          <button
            key={q}
            type="button"
            onClick={() => setBits(bits.includes(q) ? bits.filter((b) => b !== q) : [...bits, q])}
            className={chip(bits.includes(q))}
          >
            c{q}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <span>
          {bits.map((q) => `c${q}`).join(" ")} =
        </span>
        <input
          value={text}
          onChange={(event) => setText(event.target.value.replace(/[^01]/g, "").slice(0, bits.length))}
          onBlur={() => {
            if (text.length === bits.length) {
              const value = parseInt(text, 2);
              onChange(bits.length === 1 ? { qubit: bits[0], value } : { qubits: bits, value });
            } else setText(valueText);
          }}
          aria-label="Required bit values"
          className="w-24 bg-[#13213a] px-2 py-1 font-mono text-white outline-none"
        />
      </div>
      {bits.length > 1 && <p className="text-[10px] text-slate-500">All listed bits must match, in this order (e.g. 10 means c{bits[0]} = 1 and c{bits[1]} = 0).</p>}
    </div>
  );
}

function AngleInput({
  label,
  value,
  symbols,
  onChange,
  onAddSymbol,
}: {
  label: string;
  value: number | string;
  symbols: Record<string, number>;
  onChange: (value: number | string) => void;
  onAddSymbol: (symbol: string) => void;
}) {
  const [text, setText] = useState(typeof value === "number" ? formatAngle(value).replace("π", "pi") : value);

  useEffect(() => {
    setText(typeof value === "number" ? String(Number(value.toFixed(6))) : value);
  }, [value]);

  const evaluated = useMemo(() => {
    try {
      return { value: evaluateExpression(text.replace(/π/g, "pi"), symbols), error: null as string | null };
    } catch (error) {
      return { value: null, error: error instanceof Error ? error.message : "Invalid" };
    }
  }, [text, symbols]);

  const missing = expressionSymbols(text).filter((s) => !(s in symbols));
  const numeric = typeof value === "number" || (evaluated.value !== null && expressionSymbols(text).length === 0);

  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-4 font-mono text-xs text-slate-400">{label}</span>
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            const trimmed = text.trim();
            if (!trimmed) return;
            onChange(/^-?\d*\.?\d+(e-?\d+)?$/i.test(trimmed) ? Number(trimmed) : trimmed);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") (event.target as HTMLInputElement).blur();
          }}
          aria-label={`Angle ${label}`}
          className="min-w-0 flex-1 bg-[#13213a] px-2 py-1.5 font-mono text-xs text-white outline-none focus:bg-[#1a2c4c]"
          placeholder="pi/2, 0.3, theta, 2*gamma"
        />
        <span className="w-16 text-right font-mono text-[10px] text-slate-500">
          {evaluated.value !== null ? formatAngle(evaluated.value) : "—"}
        </span>
      </div>
      {numeric && evaluated.value !== null && (
        <input
          type="range"
          min={-2 * Math.PI}
          max={2 * Math.PI}
          step={Math.PI / 64}
          value={evaluated.value}
          onChange={(event) => onChange(Number(event.target.value))}
          className="mt-1.5 w-full accent-blue-500"
          aria-label={`${label} slider`}
        />
      )}
      {missing.length > 0 && (
        <button type="button" onClick={() => missing.forEach(onAddSymbol)} className="mt-1 text-[11px] text-blue-300 hover:text-blue-200">
          + Add parameter {missing.join(", ")}
        </button>
      )}
      {evaluated.error && missing.length === 0 && <p className="mt-1 text-[10px] text-red-300">{evaluated.error}</p>}
    </div>
  );
}

function MultiSelection({ lab, count, onMessage }: { lab: Lab; count: number; onMessage: (m: string) => void }) {
  const [name, setName] = useState("U");

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Selection</p>
      <h3 className="mt-1 text-base font-semibold text-white">{count} operations</h3>
      <p className="mt-1.5 text-xs leading-5 text-slate-400">Drag any of them to move the group, or turn them into a reusable custom gate.</p>

      <Section title="Make a custom gate">
        <div className="flex gap-1.5">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={24}
            aria-label="Custom gate name"
            className="min-w-0 flex-1 bg-[#13213a] px-2 py-1.5 text-xs text-white outline-none"
          />
          <button
            type="button"
            onClick={() => {
              const error = lab.makeBlockFromSelection(name);
              if (error) onMessage(error);
            }}
            className="flex items-center gap-1.5 bg-amber-600/80 px-3 text-xs font-semibold text-white hover:bg-amber-500"
          >
            <Boxes size={13} /> Make block
          </button>
        </div>
        <p className="mt-1.5 text-[10px] leading-4 text-slate-500">The block can be controlled and inverted, e.g. controlled-U^(2^k) in phase estimation.</p>
      </Section>

      <div className="mt-5 flex gap-2">
        <button type="button" onClick={() => lab.duplicateOps(lab.selection)} className="flex items-center gap-1.5 bg-[#13213a] px-3 py-2 text-xs text-slate-200 hover:bg-[#1a2c4c]">
          <Copy size={13} /> Duplicate
        </button>
        <button type="button" onClick={() => lab.removeOps(lab.selection)} className="flex items-center gap-1.5 bg-red-500/15 px-3 py-2 text-xs text-red-200 hover:bg-red-500/25">
          <Trash2 size={13} /> Delete
        </button>
      </div>
    </div>
  );
}

function CircuitSummary({ lab, metrics }: { lab: Lab; metrics: CircuitMetrics | null }) {
  const { doc } = lab;
  const rows: Array<[string, string | number]> = metrics
    ? [
        ["Qubits", doc.qubits],
        ["Operations", metrics.operations],
        ["Depth", metrics.depth],
        ["1-qubit gates", metrics.singleQubit],
        ["Multi-qubit gates", metrics.multiQubit],
        ["CNOT count", metrics.cnotCount],
        ["T count", metrics.tCount],
        ["Measurements", metrics.measurements],
      ]
    : [["Qubits", doc.qubits]];

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Circuit</p>
      <h3 className="mt-1 text-base font-semibold text-white">Overview</h3>
      <p className="mt-1.5 text-xs leading-5 text-slate-400">Select a gate to edit its angles, controls and conditions. Counts are for the expanded circuit that actually runs.</p>
      <dl className="mt-4 grid grid-cols-2 gap-1.5">
        {rows.map(([label, value]) => (
          <div key={label} className="bg-[#0f1a2b] px-3 py-2">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">{label}</dt>
            <dd className="mt-0.5 font-mono text-sm text-white">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[10px] leading-4 text-slate-500">
        Shortcuts: Delete removes · Ctrl+Z / Ctrl+Y undo/redo · Ctrl+D duplicates · arrows move · Esc stops placing.
      </p>
    </div>
  );
}

export function ParametersPanel({ lab }: { lab: Lab }) {
  const { doc } = lab;
  const [name, setName] = useState("");
  const used = useMemo(() => {
    const set = new Set<string>();
    const visit = (ops: CircuitGate[]) =>
      ops.forEach((op) => op.params?.forEach((p) => typeof p === "string" && expressionSymbols(p).forEach((s) => set.add(s))));
    visit(doc.ops);
    doc.blocks.forEach((block) => visit(block.ops));
    return set;
  }, [doc.ops, doc.blocks]);

  const names = [...new Set([...Object.keys(doc.params), ...used])].sort();

  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-400">Parameters</p>
      <p className="mt-1 text-[11px] leading-4 text-slate-500">Type a name (θ, gamma…) as a gate angle, then sweep it here or optimise it.</p>
      <div className="mt-3 space-y-3">
        {names.map((symbol) => {
          const value = doc.params[symbol];
          return (
            <div key={symbol}>
              <div className="flex items-center gap-2">
                <span className="w-16 truncate font-mono text-xs text-slate-200">{symbol}</span>
                {value === undefined ? (
                  <button type="button" onClick={() => lab.setParam(symbol, 0.5)} className="text-[11px] text-blue-300 hover:text-blue-200">
                    + set a value
                  </button>
                ) : (
                  <>
                    <input
                      type="number"
                      step={0.01}
                      value={Number(value.toFixed(4))}
                      onChange={(event) => Number.isFinite(event.target.valueAsNumber) && lab.setParam(symbol, event.target.valueAsNumber)}
                      aria-label={`${symbol} value`}
                      className="w-20 bg-[#13213a] px-2 py-1 font-mono text-xs text-white outline-none"
                    />
                    <span className="font-mono text-[10px] text-slate-500">{formatAngle(value)}</span>
                    {!used.has(symbol) && (
                      <button type="button" onClick={() => lab.setParam(symbol, null)} className="ml-auto text-slate-600 hover:text-red-300" aria-label={`Remove ${symbol}`}>
                        <Trash2 size={12} />
                      </button>
                    )}
                  </>
                )}
              </div>
              {value !== undefined && (
                <input
                  type="range"
                  min={-2 * Math.PI}
                  max={2 * Math.PI}
                  step={Math.PI / 128}
                  value={value}
                  onChange={(event) => lab.setParamsSilently({ [symbol]: Number(event.target.value) })}
                  onPointerUp={(event) => lab.setParam(symbol, Number((event.target as HTMLInputElement).value))}
                  className="mt-1 w-full accent-blue-500"
                  aria-label={`${symbol} slider`}
                />
              )}
            </div>
          );
        })}
      </div>
      <form
        className="mt-3 flex gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = name.trim();
          if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed) && !["pi", "e", "tau"].includes(trimmed)) {
            lab.setParam(trimmed, 0);
            setName("");
          }
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="new parameter"
          aria-label="New parameter name"
          className="min-w-0 flex-1 bg-[#13213a] px-2 py-1.5 font-mono text-xs text-white outline-none placeholder:text-slate-600"
        />
        <button type="submit" className="bg-[#13213a] px-3 text-xs text-slate-200 hover:bg-[#1a2c4c]">Add</button>
      </form>
    </div>
  );
}

