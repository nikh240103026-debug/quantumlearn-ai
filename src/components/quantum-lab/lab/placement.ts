import type { CircuitDocument, CircuitGate, CustomGateDefinition } from "@/lib/quantum/types";
import { GATE_INFO, IDENTITY2, IDENTITY4, PALETTE, defaultParams, type PalettePreset } from "@/lib/quantum/gates";

export type Tool =
  | { kind: "preset"; key: string }
  | { kind: "block"; blockId: string };

export function presetByKey(key: string): PalettePreset | undefined {
  return PALETTE.find((preset) => preset.key === key);
}

/**
 * Where to put the controls and second target when a preset lands on
 * qubit q: controls above if there's room, second target below, then
 * the nearest free wires.
 */
export function buildOpFromTool(
  tool: Tool,
  qubit: number,
  column: number,
  doc: CircuitDocument,
): Omit<CircuitGate, "id"> | null {
  const n = doc.qubits;

  if (tool.kind === "block") {
    const block = doc.blocks.find((item: CustomGateDefinition) => item.id === tool.blockId);
    if (!block) return null;
    const top = Math.min(qubit, n - block.size);
    if (top < 0) return null;
    return { gate: "BLOCK", blockId: block.id, qubit: top, column };
  }

  const preset = presetByKey(tool.key);
  if (!preset) return null;

  const info = GATE_INFO[preset.gate];
  const needed = preset.controls + (info.targets === 2 ? 1 : 0);
  if (needed + 1 > n) return null;

  const used = new Set([qubit]);
  const pick = (preferred: number[]) => {
    for (const q of preferred) {
      if (q >= 0 && q < n && !used.has(q)) {
        used.add(q);
        return q;
      }
    }
    return null;
  };
  const nearest = (from: number, direction: 1 | -1) => {
    const order: number[] = [];
    for (let d = 1; d < n; d++) order.push(from + d * direction);
    for (let d = 1; d < n; d++) order.push(from - d * direction);
    return order;
  };

  const op: Omit<CircuitGate, "id"> = { gate: preset.gate, qubit, column };
  if (preset.basis) op.basis = preset.basis;
  if (preset.gate === "MATRIX") op.matrix = IDENTITY2.map(([re, im]) => [re, im] as [number, number]);
  if (preset.gate === "MATRIX2") op.matrix = IDENTITY4.map(([re, im]) => [re, im] as [number, number]);

  if (info.targets === 2) {
    const t2 = pick(nearest(qubit, 1));
    if (t2 === null) return null;
    op.target2 = t2;
  }

  if (preset.controls) {
    const controls: number[] = [];
    for (let k = 0; k < preset.controls; k++) {
      const c = pick(nearest(Math.min(qubit, op.target2 ?? qubit), -1));
      if (c === null) return null;
      controls.push(c);
    }
    op.controls = controls.sort((a, b) => a - b);
  }

  const params = defaultParams(preset.gate);
  if (params) op.params = params.map((p) => (typeof p === "string" && /^[a-z]+$/i.test(p) && !["pi"].includes(p) ? "pi/2" : p));

  return op;
}

export function toolLabel(tool: Tool, doc: CircuitDocument): string {
  if (tool.kind === "block") return doc.blocks.find((block) => block.id === tool.blockId)?.name ?? "Block";
  return presetByKey(tool.key)?.label ?? tool.key;
}
