import type { ChipViewResult } from "@/lib/quantum/chips";

/*
 * The Real chip tab's state. It lives in QuantumLab (not in the lazily
 * loaded panel) so it survives switching tabs and the AI tutor can see it.
 */

export type ChipViewError = {
  message: string;
  /** busy · starting · not-available · signed-out · invalid · empty · too-big · failed */
  code?: string;
};

export type ChipViewState = {
  /** null: pick automatically (the 5-qubit chip, or the smallest that fits). */
  chipId: string | null;
  result: ChipViewResult | null;
  /** circuitSignature() of the circuit the result was made from. */
  signature: string | null;
  error: ChipViewError | null;
};

export const EMPTY_CHIP_VIEW: ChipViewState = { chipId: null, result: null, signature: null, error: null };

/** What the AI tutor gets to know about the last fit, so learners can ask why the circuit got longer. */
export function chipTutorContext(state: ChipViewState, currentSignature: string | null) {
  const result = state.result;
  if (!result) return null;
  const { fit, run } = result;
  return {
    chip: result.chipName,
    simulatedWith: "saved IBM calibration data (not a live hardware run)",
    outOfDate: currentSignature !== state.signature,
    swapsAdded: fit.swaps,
    depth: { everyQubitConnected: fit.before.depth, onTheChip: fit.after.depth },
    twoQubitGates: { everyQubitConnected: fit.before.twoQubitGates, onTheChip: fit.after.twoQubitGates },
    nativeGates: fit.nativeGates,
    chipQubitsUsed: fit.activeQubits.length,
    routingOnlyChipQubits: fit.routingQubits,
    layout: fit.layout.map((row) => `q${row.qubit}: chip qubit ${row.start} -> ${row.end}`),
    matchWithPerfectResultPercent: run ? run.match : null,
    noisyRunSkipped: result.runSkipped,
  };
}
