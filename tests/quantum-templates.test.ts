import { describe, expect, it } from "vitest";

import { QUANTUM_TEMPLATES, getTemplate, H2_GROUND_ENERGY } from "@/lib/quantum/templates";
import { expandBlockOperation, flattenCircuit } from "@/lib/quantum/circuit";
import { simulate, type EngineResult } from "@/lib/quantum/engine";
import { validateCircuit } from "@/lib/quantum/validation";
import { allQubitReports, expectation, parseObservable } from "@/lib/quantum/analysis";
import { minimize } from "@/lib/quantum/optimizer";
import { exportQasm2, exportQasm3, importQasm } from "@/lib/quantum/qasm";
import { generateCirqCode, generatePennyLaneCode, generateQiskitCode } from "@/lib/quantum/codegen";

function run(id: string, params?: Record<string, number>): EngineResult {
  const t = getTemplate(id)!;
  const doc = t.document;
  return simulate(doc.qubits, flattenCircuit(doc.ops, doc.blocks, params ?? doc.params), { noise: doc.noise });
}

/** Marginal distribution of some qubits (in the given order). */
function marginal(result: EngineResult, qubits: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  result.probabilities.forEach((p, index) => {
    if (p < 1e-12) return;
    const bits = index.toString(2).padStart(result.qubits, "0");
    const key = qubits.map((q) => bits[q]).join("");
    out[key] = (out[key] ?? 0) + p;
  });
  return out;
}

describe("template library", () => {
  it("every template validates and simulates", () => {
    expect(QUANTUM_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    for (const t of QUANTUM_TEMPLATES) {
      const d = t.document;
      const validation = validateCircuit(d.qubits, d.columns, d.ops, d.blocks, d.params);
      expect(validation.errors, t.id).toEqual([]);
      const result = run(t.id);
      const total = result.probabilities.reduce((a, b) => a + b, 0);
      expect(total, t.id).toBeCloseTo(1, 8);
    }
  });

  it("every template exports to QASM 3 and Python, and QASM 3 re-imports to the same distribution", () => {
    for (const t of QUANTUM_TEMPLATES) {
      const d = t.document;
      const qasm = exportQasm3(d.qubits, d.ops, d.blocks, d.params);
      expect(qasm).toContain("OPENQASM 3.0");
      expect(generateQiskitCode(d.qubits, d.ops, d).length).toBeGreaterThan(50);
      expect(generateCirqCode(d.qubits, d.ops, d).length).toBeGreaterThan(50);
      expect(generatePennyLaneCode(d.qubits, d.ops, d).length).toBeGreaterThan(50);

      const imported = importQasm(qasm);
      expect(imported.qubits).toBe(d.qubits);
      // QASM carries no noise model: compare against the noiseless run.
      const a = simulate(d.qubits, flattenCircuit(d.ops, d.blocks, d.params)).probabilities;
      const b = simulate(imported.qubits, flattenCircuit(imported.ops)).probabilities;
      a.forEach((p, i) => expect(Math.abs(p - b[i]), t.id).toBeLessThan(1e-9));
    }
  });

  it("QASM 2 export re-imports for circuits it can express", () => {
    for (const id of ["bell-state", "teleportation", "qft-3", "grover-3", "bit-flip-code", "qaoa-maxcut"]) {
      const d = getTemplate(id)!.document;
      const imported = importQasm(exportQasm2(d.qubits, d.ops, d.blocks, d.params));
      const a = run(id).probabilities;
      const b = simulate(imported.qubits, flattenCircuit(imported.ops)).probabilities;
      a.forEach((p, i) => expect(Math.abs(p - b[i]), id).toBeLessThan(1e-9));
    }
  });

  it("Bell, GHZ, superdense coding, Bernstein–Vazirani", () => {
    expect(marginal(run("bell-state"), [0, 1])).toEqual({ "00": expect.closeTo(0.5), "11": expect.closeTo(0.5) });
    expect(marginal(run("superdense-coding"), [0, 1])["11"]).toBeCloseTo(1, 10);
    expect(marginal(run("bernstein-vazirani"), [0, 1, 2, 3])["1011"]).toBeCloseTo(1, 10);
    expect(marginal(run("phase-kickback"), [0])["1"]).toBeCloseTo(1, 10);
  });

  it("Deutsch–Jozsa and Simon", () => {
    expect(marginal(run("deutsch-jozsa"), [0, 1, 2])["000"] ?? 0).toBeCloseTo(0, 10);
    const simon = marginal(run("simon"), [0, 1]);
    expect(Object.keys(simon).sort()).toEqual(["00", "11"]);
  });

  it("Grover 2- and 3-qubit", () => {
    expect(marginal(run("grover-2"), [0, 1])["11"]).toBeCloseTo(1, 10);
    expect(marginal(run("grover-3"), [0, 1, 2])["101"]).toBeGreaterThan(0.94);
  });

  it("phase estimation reads 001 and Shor finds period 4", () => {
    expect(marginal(run("phase-estimation"), [0, 1, 2])["001"]).toBeCloseTo(1, 10);
    const shor = marginal(run("shor-15"), [0, 1, 2, 3]);
    for (const key of ["0000", "0100", "1000", "1100"]) expect(shor[key]).toBeCloseTo(0.25, 8);
  });

  it("the ×7 mod 15 block multiplies by 7, matching its label", () => {
    const block = getTemplate("shor-15")!.document.blocks.find((b) => b.id === "mult7-mod15")!;
    for (let y = 1; y <= 14; y++) {
      const bits = y.toString(2).padStart(4, "0");
      const prep = [...bits].flatMap((bit, q) =>
        bit === "1" ? [{ id: `x${q}`, gate: "X" as const, qubit: q, column: 1 }] : [],
      );
      const ops = [...prep, { id: "u", gate: "BLOCK" as const, qubit: 0, column: 2, blockId: block.id }];
      const out = marginal(simulate(4, flattenCircuit(ops, [block], {})), [0, 1, 2, 3]);
      const expected = ((7 * y) % 15).toString(2).padStart(4, "0");
      expect(out[expected] ?? 0, `7 × ${y} mod 15`).toBeCloseTo(1, 10);
    }
  });

  it("expanding any block keeps the circuit valid and its results unchanged", () => {
    let expandedBlocks = 0;
    for (const t of QUANTUM_TEMPLATES) {
      const d = t.document;
      const before = run(t.id).probabilities;
      for (const op of d.ops.filter((o) => o.gate === "BLOCK" && !o.inverse)) {
        const block = d.blocks.find((b) => b.id === op.blockId)!;
        const { ops, added, extraColumns } = expandBlockOperation(d.ops, op, block, d.blocks);
        expect(added.length, t.id).toBe(block.ops.length);
        expect(validateCircuit(d.qubits, d.columns + extraColumns, ops, d.blocks, d.params).errors, t.id).toEqual([]);
        const after = simulate(d.qubits, flattenCircuit(ops, d.blocks, d.params), { noise: d.noise }).probabilities;
        before.forEach((p, i) => { if (Math.abs(p - after[i]) > 1e-9) throw new Error(`${t.id}: outcome ${i} changed`); });
        expandedBlocks++;
      }
    }
    expect(expandedBlocks).toBeGreaterThanOrEqual(15);
  });

  it("expanding a controlled block spreads its gates over separate columns", () => {
    const d = getTemplate("shor-15")!.document;
    const op = d.ops.find((o) => o.blockId === "mult7-mod15")!;
    const { added } = expandBlockOperation(d.ops, op, d.blocks.find((b) => b.id === op.blockId)!, d.blocks);
    expect(added.map((g) => g.column - op.column)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(added.every((g) => g.controls?.[0] === op.controls![0])).toBe(true);
  });

  it("QFT round trip is the identity", () => {
    expect(marginal(run("qft-roundtrip"), [0, 1, 2])["110"]).toBeCloseTo(1, 10);
  });

  it("teleportation and entanglement swapping", () => {
    for (const theta of [0.3, 1.2, 2.8]) {
      const result = run("teleportation", { theta });
      expect(allQubitReports(result)[2].bloch.z).toBeCloseTo(Math.cos(theta), 8);
      expect(allQubitReports(result)[2].bloch.x).toBeCloseTo(Math.sin(theta), 8);
    }
    const swap = run("entanglement-swapping");
    expect(expectation(swap, parseObservable("Z0 Z3", 4))).toBeCloseTo(1, 8);
    expect(expectation(swap, parseObservable("X0 X3", 4))).toBeCloseTo(1, 8);
  });

  it("swap test measures overlap", () => {
    const a = 0.6;
    const b = 1.9;
    const overlap = Math.cos((a - b) / 2) ** 2;
    expect(marginal(run("swap-test"), [0])["0"]).toBeCloseTo((1 + overlap) / 2, 8);
  });

  it("error-correcting codes recover the logical state", () => {
    for (const [id, theta] of [["bit-flip-code", 1.0], ["phase-flip-code", 0.7], ["shor-9", 2.1]] as const) {
      const report = allQubitReports(run(id))[0];
      expect(report.bloch.z, id).toBeCloseTo(Math.cos(theta), 8);
      expect(report.bloch.x, id).toBeCloseTo(Math.sin(theta), 8);
    }
  });

  it("noise templates lose fidelity", () => {
    expect(run("ramsey-dephasing").probabilities[1]).toBeGreaterThan(0.1);
    const ghz = marginal(run("noisy-ghz"), [0, 1, 2, 3, 4]);
    expect((ghz["00000"] ?? 0) + (ghz["11111"] ?? 0)).toBeLessThan(0.99);
  });

  it("VQE reaches the H2 ground energy and QAOA lowers the cut cost", () => {
    const vqe = getTemplate("vqe-h2")!.document;
    const terms = parseObservable(vqe.observable!, vqe.qubits);
    const names = Object.keys(vqe.params);
    const energy = (x: number[]) =>
      expectation(
        simulate(vqe.qubits, flattenCircuit(vqe.ops, vqe.blocks, Object.fromEntries(names.map((n, i) => [n, x[i]])))),
        terms,
      );
    const best = minimize("nelder-mead", energy, [0.1, 0.1, 0.1, 0.1], { maxIterations: 600 });
    expect(Math.abs(best.value - H2_GROUND_ENERGY)).toBeLessThan(1.6e-3);

    const qaoa = getTemplate("qaoa-maxcut")!.document;
    const qTerms = parseObservable(qaoa.observable!, qaoa.qubits);
    const cost = (x: number[]) =>
      expectation(simulate(3, flattenCircuit(qaoa.ops, qaoa.blocks, { gamma: x[0], beta: x[1] })), qTerms);
    const start = cost([0.1, 0.1]);
    const result = minimize("adam", cost, [0.1, 0.1], { maxIterations: 150 });
    expect(result.value).toBeLessThan(start);
    expect(result.value).toBeLessThan(-0.3);
  });
});
