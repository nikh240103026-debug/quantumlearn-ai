"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, Cpu, Maximize2, Minimize2, Play, RefreshCw } from "lucide-react";

import type { CircuitDocument, PrimitiveOp } from "@/lib/quantum/types";
import { flattenCircuit } from "@/lib/quantum/circuit";
import {
  CHIPS,
  MAX_CHIP_RUN_QUBITS,
  MAX_CHIP_RUN_SHOTS,
  chipQiskitCode,
  circuitSignature,
  defaultChipFor,
  describeChange,
  formatMicroseconds,
  formatPercent,
  formatSnapshotDate,
  getChip,
  hasGates,
  loadChipData,
  mapSummary,
  unsupportedReason,
  workingQubits,
  type ChipData,
  type ChipFit,
  type ChipRun,
} from "@/lib/quantum/chips";
import { signInPath } from "@/lib/return-to";
import { StartingNotice } from "@/components/ui/StartingNotice";

import { PanelTitle, SmallButton, Stat } from "../ui";
import type { ChipViewState } from "../chipState";

/*
 * The Quantum Lab's "Real chip" tab: pick a saved IBM chip, see its map,
 * fit the circuit onto it (SWAPs, extra depth) and run it with that chip's
 * own error rates. Simulated with saved data from real chips, never a run
 * on real hardware. Loaded only when the tab opens.
 */

type Busy = "fit" | "run" | null;

type ViewProps = {
  doc: CircuitDocument;
  /** The whole circuit, flattened (null if it can't be built). */
  flat: PrimitiveOp[] | null;
  valid: boolean;
  shots: number;
  chipId: string;
  /** The selected chip's saved data, once loaded. */
  chip: ChipData | null;
  state: ChipViewState;
  busy: Busy;
  onPickChip: (id: string) => void;
  onFit: () => void;
  onRun: () => void;
};

const UNIT = 40;

/* ------------------------------------------------------------------ */
/* Container: loads data, calls the API                                */
/* ------------------------------------------------------------------ */

export default function ChipPanel({
  doc,
  valid,
  shots,
  state,
  onState,
}: {
  doc: CircuitDocument;
  valid: boolean;
  shots: number;
  state: ChipViewState;
  onState: (update: (previous: ChipViewState) => ChipViewState) => void;
}) {
  const flat = useMemo(() => {
    try {
      return flattenCircuit(doc.ops, doc.blocks, doc.params);
    } catch {
      return null;
    }
  }, [doc.ops, doc.blocks, doc.params]);

  const chipId = state.chipId ?? defaultChipFor(doc.qubits).id;
  const [loaded, setLoaded] = useState<ChipData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const chip = loaded?.id === chipId ? loaded : null;

  useEffect(() => {
    let current = true;
    loadChipData(chipId)
      .then((data) => {
        if (current) {
          setLoaded(data);
          setLoadError(null);
        }
      })
      .catch(() => current && setLoadError("This chip's map couldn't be loaded. Check your connection and try again."));
    return () => {
      current = false;
    };
  }, [chipId]);

  async function send(run: boolean) {
    if (!flat || busy) return;
    const signature = circuitSignature(doc.qubits, flat);
    setBusy(run ? "run" : "fit");
    onState((previous) => ({ ...previous, error: null }));

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 150_000);
    try {
      let response: Response;
      try {
        response = await fetch("/api/quantum-lab/chip", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chip: chipId, qubits: doc.qubits, shots: Math.min(shots, MAX_CHIP_RUN_SHOTS), circuit: flat, run }),
          signal: controller.signal,
        });
      } catch (error) {
        throw Object.assign(
          new Error(
            error instanceof DOMException && error.name === "AbortError"
              ? "The simulator took too long. It may still be starting; please try again in a moment."
              : "Couldn't reach the simulator. Check your internet connection and try again.",
          ),
          { code: "starting" },
        );
      }
      if (response.status === 401) throw Object.assign(new Error("Sign in to fit circuits onto a chip."), { code: "signed-out" });
      if (response.status === 429) throw Object.assign(new Error("Too many requests in a short time. Wait a minute and try again."), { code: "busy" });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw Object.assign(new Error(data?.error ?? "The real-chip view failed. Please try again."), { code: data?.code ?? "failed" });
      }
      // If the learner picked another chip meanwhile, the panel hides this result.
      onState((previous) => ({ ...previous, result: data, signature, error: null }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "The real-chip view failed. Please try again.";
      const code = (error as { code?: string }).code;
      onState((previous) => ({ ...previous, error: { message, code } }));
    } finally {
      window.clearTimeout(timer);
      setBusy(null);
    }
  }

  return (
    <div>
      <ChipPanelView
        doc={doc}
        flat={flat}
        valid={valid}
        shots={shots}
        chipId={chipId}
        chip={chip}
        state={state}
        busy={busy}
        onPickChip={(id) => onState(() => ({ chipId: id, result: null, signature: null, error: null }))}
        onFit={() => void send(false)}
        onRun={() => void send(true)}
      />
      {loadError && !chip && <p className="mt-3 text-xs text-red-300">{loadError}</p>}
      <StartingNotice running={busy !== null} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* View: everything on screen, from props                              */
/* ------------------------------------------------------------------ */

export function ChipPanelView({ doc, flat, valid, shots, chipId, chip, state, busy, onPickChip, onFit, onRun }: ViewProps) {
  const entry = getChip(chipId) ?? CHIPS[0];
  const signature = flat ? circuitSignature(doc.qubits, flat) : null;
  const result = state.result && state.result.chip === chipId ? state.result : null;
  const outOfDate = Boolean(result && signature !== state.signature);
  const fit = result?.fit ?? null;

  const tooBig = doc.qubits > workingQubits(entry);
  const blocked = !flat
    ? { code: "invalid", text: "This circuit can't be built yet. Fix the problems in the Issues tab first." }
    : !hasGates(flat)
      ? { code: "empty", text: "Your circuit is empty. Add some gates, then fit it onto the chip. You can still explore the map." }
      : !valid
        ? { code: "invalid", text: "Fix the circuit problems first (see the Issues tab)." }
        : tooBig
          ? {
              code: "too-big",
              text: `This circuit has ${doc.qubits} qubits, but ${entry.name} has only ${workingQubits(entry)} working qubits. Pick a bigger chip.`,
            }
          : unsupportedReason(flat)
            ? { code: "unsupported", text: unsupportedReason(flat)! }
            : null;

  const runShots = Math.min(shots, MAX_CHIP_RUN_SHOTS);
  const runLimit =
    doc.qubits > MAX_CHIP_RUN_QUBITS
      ? `Runs with a chip's noise are limited to ${MAX_CHIP_RUN_QUBITS} circuit qubits; this circuit has ${doc.qubits}.`
      : null;
  const snapshot = formatSnapshotDate(entry.snapshotDate);

  return (
    <div className="space-y-4">
      <PanelTitle eyebrow="Real chip" title="Fit your circuit onto a real quantum computer" />
      <p className="-mt-2 text-xs leading-5 text-slate-400">
        Here every qubit can work with every other one. On a real chip, a qubit can only work with its neighbours, and every gate has its own error
        rate. Pick a chip, fit your circuit onto it, then run it with that chip&apos;s noise.
      </p>

      {/* 1. Chip picker */}
      <fieldset className="m-0 min-w-0 p-0">
        <legend className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Pick a chip</legend>
        <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
          {CHIPS.map((option) => {
            const selected = option.id === chipId;
            const small = doc.qubits > workingQubits(option);
            return (
              <label
                key={option.id}
                className={`block cursor-pointer p-3 transition has-[:focus-visible]:bg-[#1a2c4c] ${selected ? "bg-blue-600/25" : "bg-[#0f1a2b] hover:bg-[#13213a]"}`}
              >
                <input
                  type="radio"
                  name="real-chip"
                  value={option.id}
                  checked={selected}
                  onChange={() => onPickChip(option.id)}
                  className="sr-only"
                />
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`text-xs font-semibold ${selected ? "text-white" : "text-slate-200"}`}>
                    {selected && <Check size={11} className="mr-1 inline" aria-hidden="true" />}
                    {option.name}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{option.qubits} qubits</span>
                </span>
                <span className="mt-1 block text-[11px] leading-4 text-slate-400">{option.summary}</span>
                {small && <span className="mt-1 block text-[10px] font-semibold text-amber-300">Too small for this {doc.qubits}-qubit circuit</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* 2. Chip map */}
      {chip ? <ChipMap chip={chip} fit={fit} stale={outOfDate} /> : <p className="bg-[#0b1424] p-4 text-xs text-slate-500">Loading the map of {entry.name}…</p>}

      {/* Fit */}
      <div className="space-y-2">
        {blocked && (
          <p role="status" data-state={blocked.code} className="bg-amber-500/10 p-3 text-xs leading-5 text-amber-100">
            {blocked.text}
          </p>
        )}
        {blocked?.code === "too-big" && defaultChipFor(doc.qubits).id !== chipId && workingQubits(defaultChipFor(doc.qubits)) >= doc.qubits && (
          <SmallButton onClick={() => onPickChip(defaultChipFor(doc.qubits).id)}>Use {defaultChipFor(doc.qubits).name}</SmallButton>
        )}
        {outOfDate && (
          <p role="status" data-state="out-of-date" className="bg-amber-500/10 p-3 text-xs text-amber-100">
            <span className="font-semibold">Out of date.</span> Your circuit changed after this fit, so the numbers below are for the old circuit.
          </p>
        )}
        {state.error && <ChipError error={state.error} onRetry={onFit} />}
        <div className="flex flex-wrap items-center gap-2">
          <SmallButton tone="primary" disabled={Boolean(blocked) || busy !== null} onClick={onFit}>
            {outOfDate ? <RefreshCw size={12} /> : <Cpu size={12} />}
            {busy === "fit" ? "Fitting…" : outOfDate ? "Fit again" : result ? `Fit again onto ${entry.name}` : `Fit onto ${entry.name}`}
          </SmallButton>
          {fit && <span className="text-[10px] text-slate-500">Fitted in {Math.round(fit.fitTimeMs)} ms with Qiskit (optimization level 1).</span>}
        </div>
      </div>

      {/* 3. What changed */}
      {fit && chip && flat && <WhatChanged fit={fit} chip={chip} flat={flat} stale={outOfDate} />}

      {/* 4. Run with the chip's noise */}
      {fit && (
        <section aria-label="Run with this chip's noise" className={`space-y-3 bg-[#0b1424] p-3 ${outOfDate ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-white">Run with this chip&apos;s noise</h4>
            <SmallButton tone="primary" disabled={Boolean(blocked) || Boolean(runLimit) || busy !== null} onClick={onRun}>
              <Play size={12} /> {busy === "run" ? "Running…" : `Run ${runShots.toLocaleString()} shots`}
            </SmallButton>
          </div>
          {shots > MAX_CHIP_RUN_SHOTS && <p className="text-[11px] text-slate-400">Chip runs use at most {MAX_CHIP_RUN_SHOTS.toLocaleString()} shots.</p>}
          {runLimit && <p className="text-[11px] text-amber-200">{runLimit} The fit above still shows how it lands on the chip.</p>}
          {result?.runSkipped && (
            <p role="status" data-state="run-skipped" className="bg-amber-500/10 p-3 text-xs text-amber-100">
              {result.runSkipped}
            </p>
          )}
          {result?.run ? (
            <RunChart run={result.run} qubits={result.qubits} />
          ) : (
            !result?.runSkipped &&
            !runLimit && (
              <p className="text-[11px] text-slate-400">
                Simulates the fitted circuit with {entry.name}&apos;s own gate errors, T1/T2 decay and readout errors, and compares it with the perfect result.
              </p>
            )
          )}
        </section>
      )}

      {/* 5. Try it in Qiskit */}
      {chip && flat && hasGates(flat) && !tooBig && !unsupportedReason(flat) && <QiskitCode chip={chip} qubits={doc.qubits} flat={flat} shots={runShots} />}

      {/* 6. Small print */}
      <p className="text-[10px] leading-4 text-slate-500">
        Simulated with saved IBM data for {entry.name}
        {entry.processor ? ` (${entry.processor})` : ""}, not a live hardware run. Error rates change daily on real chips.
        {snapshot ? ` This data was saved on ${snapshot}.` : ""} Source: qiskit-ibm-runtime&apos;s {entry.fakeClass}, Apache 2.0.
      </p>
    </div>
  );
}

function ChipError({ error, onRetry }: { error: NonNullable<ChipViewState["error"]>; onRetry: () => void }) {
  if (error.code === "signed-out") {
    return (
      <div role="status" data-state="signed-out" className="bg-indigo-400/[.08] p-3 text-xs leading-5 text-indigo-100">
        <p className="font-semibold text-white">Sign in to fit and run circuits on a chip.</p>
        <p className="mt-1 text-indigo-100/75">
          Fitting uses our quantum simulator, which needs an account. You can still pick a chip and explore its map.{" "}
          <Link href={signInPath("/quantum-lab")} className="font-semibold text-indigo-200 underline underline-offset-4 hover:text-white">
            Sign in
          </Link>{" "}
          or{" "}
          <Link href="/signup" className="font-semibold text-indigo-200 underline underline-offset-4 hover:text-white">
            create a free account
          </Link>
          .
        </p>
      </div>
    );
  }
  const retry = error.code === "busy" || error.code === "starting";
  const tone = retry || error.code === "not-available" ? "bg-amber-500/10 text-amber-100" : "bg-red-500/10 text-red-200";
  return (
    <div role="alert" data-state={error.code ?? "failed"} className={`flex flex-wrap items-start gap-2 p-3 text-xs ${tone}`}>
      <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">{error.message}</p>
      {retry && <SmallButton onClick={onRetry}>Try again</SmallButton>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The map                                                             */
/* ------------------------------------------------------------------ */

function ChipMap({ chip, fit, stale }: { chip: ChipData; fit: ChipFit | null; stale: boolean }) {
  const large = chip.qubits > 20;
  const [whole, setWhole] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const leftOut = useMemo(() => new Set(chip.skipped.qubits), [chip]);
  const holders = useMemo(() => new Map((fit?.layout ?? []).map((row) => [row.start, row.qubit])), [fit]);
  const routing = useMemo(() => new Set(fit?.routingQubits ?? []), [fit]);
  const used = useMemo(() => new Set((fit?.connections ?? []).map(([a, b]) => `${a}-${b}`)), [fit]);
  const pairs = useMemo(() => {
    const seen = new Map<string, [number, number]>();
    for (const link of chip.connections) {
      const [a, b] = [link.from, link.to].sort((x, y) => x - y);
      seen.set(`${a}-${b}`, [a, b]);
    }
    return [...seen.values()];
  }, [chip]);

  const zoomed = large && fit && !whole;
  const box = useMemo(() => {
    const shown = zoomed ? fit!.activeQubits : chip.positions.map((_, q) => q);
    const xs = shown.map((q) => chip.positions[q][0]);
    const ys = shown.map((q) => chip.positions[q][1]);
    let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = zoomed ? 1.2 : 0.8;
    // A zoomed view keeps some of the chip around the part in use.
    if (zoomed) {
      const grow = (low: number, high: number, min: number) => {
        const extra = Math.max(0, min - (high - low)) / 2;
        return [low - extra, high + extra];
      };
      [x0, x1] = grow(x0, x1, 5);
      [y0, y1] = grow(y0, y1, 3);
    }
    return { x: (x0 - pad) * UNIT, y: (y0 - pad) * UNIT, w: (x1 - x0 + 2 * pad) * UNIT, h: (y1 - y0 + 2 * pad) * UNIT };
  }, [chip, fit, zoomed]);

  const position = (q: number) => ({ x: chip.positions[q][0] * UNIT, y: chip.positions[q][1] * UNIT });
  const choice = picked !== null && picked < chip.qubits ? picked : null;

  return (
    <figure className="m-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Legend />
        {large && fit && (
          <SmallButton onClick={() => setWhole((value) => !value)}>
            {whole ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            {whole ? "Zoom to the part in use" : "Show whole chip"}
          </SmallButton>
        )}
      </div>

      <div className={`bg-[#0b1424] ${stale ? "opacity-60" : ""}`}>
        <svg
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          // Small chips would draw huge dots across a wide screen.
          style={{ maxWidth: Math.max(320, box.w * 1.5) }}
          className="mx-auto block h-auto max-h-[440px] w-full"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
          data-testid="chip-map"
        >
          {chip.skipped.connectionPairs.map(([a, b]) => {
            const [p, q] = [position(a), position(b)];
            return <line key={`x${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className="stroke-slate-700" strokeWidth={1.5} strokeDasharray="3 5" />;
          })}
          {pairs.map(([a, b]) => {
            const [p, q] = [position(a), position(b)];
            const inUse = used.has(`${a}-${b}`);
            return (
              <line
                key={`${a}-${b}`}
                x1={p.x}
                y1={p.y}
                x2={q.x}
                y2={q.y}
                className={inUse ? "stroke-blue-400" : "stroke-slate-600"}
                strokeWidth={inUse ? 5 : 2}
                strokeLinecap="round"
              />
            );
          })}
          {chip.positions.map((_, q) => {
            const { x, y } = position(q);
            const holder = holders.get(q);
            const isRouting = routing.has(q);
            const select = () => setPicked(q);
            const common = { onClick: select, style: { cursor: "pointer" } };
            if (leftOut.has(q)) {
              return (
                <g key={q} {...common}>
                  <circle cx={x} cy={y} r={7} className="fill-slate-800" />
                  <text x={x} y={y + 3.5} textAnchor="middle" className="fill-slate-500 text-[11px] font-bold">
                    ×
                  </text>
                </g>
              );
            }
            return (
              <g key={q} {...common}>
                {choice === q && <circle cx={x} cy={y} r={19} className="fill-blue-400/30" />}
                {isRouting ? (
                  <rect x={x - 11} y={y - 11} width={22} height={22} transform={`rotate(45 ${x} ${y})`} className="fill-amber-400" />
                ) : (
                  <circle cx={x} cy={y} r={holder !== undefined ? 14 : 11} className={holder !== undefined ? "fill-blue-500" : "fill-slate-700"} />
                )}
                <text
                  x={x}
                  y={y + (holder !== undefined ? 4 : 3)}
                  textAnchor="middle"
                  className={`font-mono ${holder !== undefined ? "fill-white text-[11px] font-bold" : isRouting ? "fill-slate-950 text-[9px] font-bold" : "fill-slate-300 text-[8px]"}`}
                >
                  {holder !== undefined ? `q${holder}` : q}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <QubitDetails chip={chip} fit={fit} qubit={choice} onPick={setPicked} />

      <figcaption className="text-[11px] leading-5 text-slate-400">{mapSummary(chip, fit)}</figcaption>
    </figure>
  );
}

function Legend() {
  const item = "inline-flex items-center gap-1.5";
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400" aria-label="Map key">
      <li className={item}>
        <svg width="12" height="12" aria-hidden="true">
          <circle cx="6" cy="6" r="6" className="fill-blue-500" />
        </svg>
        Holds one of your qubits (q0, q1…)
      </li>
      <li className={item}>
        <svg width="12" height="12" aria-hidden="true">
          <rect x="2" y="2" width="8" height="8" transform="rotate(45 6 6)" className="fill-amber-400" />
        </svg>
        Used only for routing (diamond)
      </li>
      <li className={item}>
        <svg width="16" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="15" y2="4" className="stroke-blue-400" strokeWidth="4" strokeLinecap="round" />
        </svg>
        Connection your circuit uses
      </li>
      <li className={item}>
        <svg width="16" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="15" y2="4" className="stroke-slate-500" strokeWidth="1.5" strokeDasharray="3 3" />
        </svg>
        Broken connection (dashed)
      </li>
      <li className={item}>
        <span className="font-bold text-slate-500" aria-hidden="true">
          ×
        </span>
        Left out (broken)
      </li>
    </ul>
  );
}

function QubitDetails({ chip, fit, qubit, onPick }: { chip: ChipData; fit: ChipFit | null; qubit: number | null; onPick: (q: number | null) => void }) {
  const holders = new Map((fit?.layout ?? []).map((row) => [row.start, row.qubit]));
  const enders = new Map((fit?.layout ?? []).filter((row) => row.start !== row.end).map((row) => [row.end, row.qubit]));
  const data = qubit !== null ? chip.qubitData[qubit] : null;
  const label = (q: number) => {
    const holder = holders.get(q);
    if (chip.skipped.qubits.includes(q)) return `${q} (left out)`;
    if (holder !== undefined) return `${q} (q${holder})`;
    if (fit?.routingQubits.includes(q)) return `${q} (routing)`;
    return String(q);
  };
  const order = [...chip.positions.keys()].sort((a, b) => Number(holders.has(b)) - Number(holders.has(a)) || a - b);

  return (
    <div className="space-y-2">
      <label className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        Qubit details
        <select
          value={qubit ?? ""}
          onChange={(event) => onPick(event.target.value === "" ? null : Number(event.target.value))}
          className="bg-[#13213a] px-2 py-1 font-mono text-[11px] text-white outline-none"
        >
          <option value="">Tap a qubit on the map, or pick one</option>
          {order.map((q) => (
            <option key={q} value={q}>
              Qubit {label(q)}
            </option>
          ))}
        </select>
      </label>
      {data && qubit !== null && (
        <div role="status" aria-live="polite" className="bg-[#0f1a2b] p-3">
          <p className="text-xs font-semibold text-white">
            Chip qubit {qubit}
            {holders.has(qubit) ? ` · q${holders.get(qubit)} starts here` : ""}
            {enders.has(qubit) ? ` · q${enders.get(qubit)} ends here` : ""}
            {fit?.routingQubits.includes(qubit) ? " · used only for routing" : ""}
          </p>
          {data.broken ? (
            <p className="mt-1 text-[11px] text-amber-200">Left out: {data.broken}.</p>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <Stat label="T1" value={formatMicroseconds(data.t1)} hint="How long |1⟩ lasts before it decays to |0⟩" />
              <Stat label="T2" value={formatMicroseconds(data.t2)} hint="How long a superposition keeps its phase" />
              <Stat label="Readout error" value={formatPercent(data.readoutError)} hint="How often a measurement reads the wrong value" />
              <Stat label="Gate error (√X)" value={formatPercent(data.gates.sx?.error)} hint="Error of one single-qubit √X gate" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* What changed                                                        */
/* ------------------------------------------------------------------ */

function WhatChanged({ fit, chip, flat, stale }: { fit: ChipFit; chip: ChipData; flat: PrimitiveOp[]; stale: boolean }) {
  const rows = [
    { label: "Depth", before: fit.before.depth, after: fit.after.depth },
    { label: "Two-qubit gates", before: fit.before.twoQubitGates, after: fit.after.twoQubitGates },
  ];
  return (
    <section aria-label="What changed" className={`space-y-2 bg-[#0b1424] p-3 ${stale ? "opacity-60" : ""}`}>
      <h4 className="text-xs font-semibold text-white">What changed</h4>
      <table className="w-full max-w-md text-left text-xs">
        <thead>
          <tr className="text-[10px] uppercase tracking-wider text-slate-500">
            <th scope="col" className="py-1 pr-3 font-semibold">
              <span className="sr-only">Measure</span>
            </th>
            <th scope="col" className="py-1 pr-3 font-semibold">Every qubit connected</th>
            <th scope="col" className="py-1 font-semibold">On {chip.name}</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="py-1 pr-3 font-sans font-normal text-slate-300">
                {row.label}
              </th>
              <td className="py-1 pr-3 text-slate-200">{row.before}</td>
              <td className={`py-1 ${row.after > row.before ? "text-amber-300" : "text-emerald-300"}`}>
                {row.after}
                {row.after !== row.before && <span className="ml-1 text-[10px] text-slate-500">({row.after > row.before ? "+" : ""}{row.after - row.before})</span>}
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-1 pr-3 font-sans font-normal text-slate-300">
              SWAPs added
            </th>
            <td className="py-1 pr-3 text-slate-200">0</td>
            <td className={`py-1 ${fit.swaps ? "text-amber-300" : "text-emerald-300"}`}>{fit.swaps}</td>
          </tr>
        </tbody>
      </table>
      <p className="text-xs leading-5 text-slate-300">{describeChange(fit, chip, flat)}</p>
      <p className="text-[10px] text-slate-500">Both columns use the chip&apos;s own gates ({fit.nativeGates.join(", ")}), so the difference comes only from its layout.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Perfect vs noisy                                                    */
/* ------------------------------------------------------------------ */

function RunChart({ run, qubits }: { run: ChipRun; qubits: number }) {
  const rows = useMemo(() => {
    const keys = run.idealProbabilities
      .map((ideal, index) => ({ key: index.toString(2).padStart(qubits, "0"), ideal, noisy: run.probabilities[index] ?? 0 }))
      .filter((row) => row.ideal > 1e-6 || row.noisy > 0);
    const top = [...keys].sort((a, b) => Math.max(b.ideal, b.noisy) - Math.max(a.ideal, a.noisy)).slice(0, 32);
    return { shown: top.sort((a, b) => parseInt(a.key, 2) - parseInt(b.key, 2)), hidden: keys.length - top.length };
  }, [run, qubits]);
  const max = Math.max(1e-9, ...rows.shown.map((row) => Math.max(row.ideal, row.noisy)));
  const tone = run.match >= 90 ? "good" : run.match >= 70 ? "default" : "warn";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <Stat label="Match with perfect" value={`${run.match.toFixed(1)}%`} tone={tone} hint="100% × (1 − total variation distance)" />
        <Stat label="Shots" value={run.shots.toLocaleString()} />
        <Stat label="Chip qubits simulated" value={run.activeQubits} />
        <Stat label="Run time" value={`${(run.runTimeMs / 1000).toFixed(1)} s`} hint={run.method === "density_matrix" ? "Density-matrix simulation" : "Statevector simulation with noise"} />
      </div>
      <div className="flex flex-wrap gap-3 text-[10px] text-slate-400" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-4 bg-blue-500" /> Perfect (top bar)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-4 bg-amber-400" /> With the chip&apos;s noise (bottom bar)
        </span>
      </div>
      <ul className="space-y-1.5" aria-label="Perfect and noisy results">
        {rows.shown.map((row) => (
          <li key={row.key} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2">
            <span className="font-mono text-[11px] text-slate-300">|{row.key}⟩</span>
            <span className="sr-only">
              perfect {formatPercent(row.ideal, 1)}, with the chip&apos;s noise {formatPercent(row.noisy, 1)}
            </span>
            <span className="space-y-0.5" aria-hidden="true">
              <span className="flex items-center gap-2">
                <span className="h-2 bg-blue-500" style={{ width: `${(row.ideal / max) * 85}%` }} />
                <span className="font-mono text-[10px] text-slate-400">{formatPercent(row.ideal, 1)}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 bg-amber-400" style={{ width: `${(row.noisy / max) * 85}%` }} />
                <span className="font-mono text-[10px] text-slate-400">{formatPercent(row.noisy, 1)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
      {rows.hidden > 0 && <p className="text-[10px] text-slate-500">{rows.hidden} rarer outcomes not shown.</p>}
      <p className="text-[11px] leading-5 text-slate-400">
        Outcomes that should never happen show up because of the chip&apos;s errors; the longer the fitted circuit, the more of them.
        Qubit 0 is the leftmost bit.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Try it in Qiskit                                                    */
/* ------------------------------------------------------------------ */

function QiskitCode({ chip, qubits, flat, shots }: { chip: ChipData; qubits: number; flat: PrimitiveOp[]; shots: number }) {
  const [copied, setCopied] = useState(false);
  const code = useMemo(() => chipQiskitCode(chip, qubits, flat, shots), [chip, qubits, flat, shots]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <section aria-label="Try it in Qiskit" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-white">Try it in Qiskit</h4>
        <SmallButton
          onClick={() => {
            void navigator.clipboard?.writeText(code).then(() => setCopied(true), () => undefined);
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy code"}
        </SmallButton>
      </div>
      <p className="text-[11px] text-slate-400">
        Repeats this on your own computer with Qiskit&apos;s <span className="font-mono">{chip.fakeClass}</span>, the same saved data.
      </p>
      <pre className="max-h-72 overflow-auto bg-[#050b14] p-3 font-mono text-[11px] leading-5 text-slate-200" tabIndex={0} aria-label="Python code">
        {code}
      </pre>
    </section>
  );
}
