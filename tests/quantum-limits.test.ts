import { describe, expect, it } from "vitest";

import { labNotices, LIMIT_TABLE, PRECAUTIONS } from "@/lib/quantum/limits";
import { createDocument, flattenCircuit, DEFAULT_NOISE } from "@/lib/quantum/circuit";
import type { CircuitDocument } from "@/lib/quantum/types";
import { validateWireCircuit } from "@/lib/quantum/wire";

const ids = (doc: CircuitDocument, backend: Parameters<typeof labNotices>[0]["backend"] = "local", shots = 1000) =>
  labNotices({ doc, flat: flattenCircuit(doc.ops, doc.blocks, doc.params), backend, shots }).map((n) => n.id);

describe("lab limits and notices", () => {
  it("documents every limit and precaution", () => {
    expect(LIMIT_TABLE.length).toBeGreaterThanOrEqual(8);
    expect(PRECAUTIONS.length).toBeGreaterThanOrEqual(5);
  });

  it("is quiet for a small ideal circuit on the browser simulator", () => {
    expect(ids(createDocument(2, [{ id: "h", gate: "H", qubit: 0, column: 0 }]))).toEqual([]);
  });

  it("warns at large sizes and stops at the maximum", () => {
    expect(ids(createDocument(10))).toContain("large-circuit");
    expect(ids(createDocument(12))).toContain("max-qubits");
  });

  it("explains noise limits", () => {
    expect(ids(createDocument(7, [], { noise: DEFAULT_NOISE }))).toContain("live-noise");
    expect(ids(createDocument(9, [], { noise: DEFAULT_NOISE }))).toContain("trajectory-noise");
    expect(ids(createDocument(9, [], { noise: DEFAULT_NOISE }), "qiskit-aer")).not.toContain("trajectory-noise");
    expect(ids(createDocument(2, [], { noise: DEFAULT_NOISE }), "qbraid")).toContain("qbraid-noise");
    expect(ids(createDocument(2, [], { noise: DEFAULT_NOISE }), "cirq")).not.toContain("qbraid-noise");
  });

  it("flags dynamic circuits on qBraid but not final measurements", () => {
    const finalOnly = createDocument(2, [
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "m", gate: "M", qubit: 0, column: 1 },
    ]);
    expect(ids(finalOnly, "qbraid")).not.toContain("qbraid-dynamic");

    const dynamic = createDocument(2, [
      { id: "m", gate: "M", qubit: 0, column: 0 },
      { id: "x", gate: "X", qubit: 1, column: 1, condition: { qubit: 0, value: 1 } },
    ]);
    expect(ids(dynamic, "qbraid")).toContain("qbraid-dynamic");
    expect(ids(dynamic, "qiskit-aer")).not.toContain("qbraid-dynamic");
  });

  it("tells users about cloud engines and slow runs", () => {
    expect(ids(createDocument(2), "pennylane")).toContain("cloud-engine");
    expect(ids(createDocument(9), "qiskit-aer", 100000)).toContain("slow-run");
  });

  it("server-side wire validation accepts noise for every engine payload", () => {
    const flat = flattenCircuit([{ id: "h", gate: "H", qubit: 0, column: 0 }]);
    expect(validateWireCircuit(flat, 1, DEFAULT_NOISE).ok).toBe(true);
    expect(validateWireCircuit(flat, 1, { ...DEFAULT_NOISE, readout: 2 }).ok).toBe(false);
  });
});

describe("noisy density-matrix engines", () => {
  it("warns or blocks large noisy Cirq/PennyLane runs", () => {
    const small = createDocument(8, [{ id: "h", gate: "H", qubit: 0, column: 0 }], { noise: DEFAULT_NOISE });
    expect(ids(small, "cirq")).toContain("density-noise-slow");
    const many = createDocument(10, Array.from({ length: 50 }, (_, i) => ({ id: `h${i}`, gate: "H" as const, qubit: i % 10, column: Math.floor(i / 10) })), { noise: DEFAULT_NOISE });
    expect(ids(many, "pennylane")).toContain("density-noise-limit");
    expect(ids(many, "qiskit-aer")).not.toContain("density-noise-limit");
  });
});
