"use client";

import { useEffect, useMemo, useState } from "react";

import type { CircuitDocument, PrimitiveOp } from "@/lib/quantum/types";
import { circuitMetrics, flattenCircuit, type CircuitMetrics } from "@/lib/quantum/circuit";
import { simulate, noiseIsActive, type EngineResult } from "@/lib/quantum/engine";
import { allQubitReports, statePurity, type QubitReport } from "@/lib/quantum/analysis";
import { validateCircuit, type CircuitValidationResult } from "@/lib/quantum/validation";

import { LIVE_NOISE_QUBITS } from "@/lib/quantum/limits";
import { isHeavy, simulateInBackground } from "./simWorkerClient";

export { LIVE_NOISE_QUBITS };

export type LiveSimulation = {
  validation: CircuitValidationResult;
  flat: PrimitiveOp[] | null;
  buildError: string | null;
  result: EngineResult | null;
  reports: QubitReport[];
  purity: number;
  metrics: CircuitMetrics | null;
  /** True when the live view includes the noise model. */
  liveNoise: boolean;
  /** A background simulation is still running (the result shown may be from the previous edit). */
  updating: boolean;
};

export function useSimulation(doc: CircuitDocument, step: number | null): LiveSimulation {
  const validation = useMemo(
    () => validateCircuit(doc.qubits, doc.columns, doc.ops, doc.blocks, doc.params),
    [doc.qubits, doc.columns, doc.ops, doc.blocks, doc.params],
  );

  const built = useMemo(() => {
    try {
      const ops = step === null ? doc.ops : doc.ops.filter((op) => op.column <= step);
      return { flat: flattenCircuit(ops, doc.blocks, doc.params), error: null as string | null };
    } catch (error) {
      return { flat: null, error: error instanceof Error ? error.message : "The circuit can't be built." };
    }
  }, [doc.ops, doc.blocks, doc.params, step]);

  const fullFlat = useMemo(() => {
    if (step === null) return built.flat;
    try {
      return flattenCircuit(doc.ops, doc.blocks, doc.params);
    } catch {
      return null;
    }
  }, [doc.ops, doc.blocks, doc.params, step, built.flat]);

  const liveNoise = noiseIsActive(doc.noise) && doc.qubits <= LIVE_NOISE_QUBITS;

  const heavy = Boolean(built.flat && isHeavy(doc.qubits, built.flat.length, liveNoise));

  // Small circuits: simulate synchronously on every edit.
  const syncResult = useMemo(() => {
    if (heavy || !built.flat || !validation.valid) return null;
    try {
      return simulate(doc.qubits, built.flat, { noise: liveNoise ? doc.noise : null });
    } catch {
      return null;
    }
  }, [heavy, built.flat, validation.valid, doc.qubits, doc.noise, liveNoise]);

  // Large circuits: simulate in a background worker so the editor stays responsive.
  const [asyncResult, setAsyncResult] = useState<EngineResult | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!heavy || !built.flat || !validation.valid) {
      setUpdating(false);
      return;
    }
    let cancelled = false;
    setUpdating(true);
    simulateInBackground(doc.qubits, built.flat, liveNoise ? doc.noise ?? null : null)
      .then(({ result }) => {
        if (!cancelled) setAsyncResult(result);
      })
      .catch(() => {
        if (!cancelled) setAsyncResult(null);
      })
      .finally(() => {
        if (!cancelled) setUpdating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [heavy, built.flat, validation.valid, doc.qubits, doc.noise, liveNoise]);

  const result = heavy
    ? asyncResult && asyncResult.qubits === doc.qubits && validation.valid
      ? asyncResult
      : null
    : syncResult;

  const reports = useMemo(() => (result ? allQubitReports(result) : []), [result]);
  // Purity of many measurement branches is O(branches²·2ⁿ); skip it when that gets large.
  const purity = useMemo(() => (result && result.branches.length <= 64 ? statePurity(result) : NaN), [result]);
  const metrics = useMemo(() => (fullFlat ? circuitMetrics(doc.qubits, fullFlat) : null), [fullFlat, doc.qubits]);

  return {
    validation,
    flat: built.flat,
    buildError: built.error,
    result,
    reports,
    purity,
    metrics,
    liveNoise,
    updating: heavy && updating,
  };
}
