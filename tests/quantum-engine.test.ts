import { describe, expect, it } from "vitest";

import type { CircuitGate, Complex, PrimitiveOp } from "@/lib/quantum/types";
import { simulate, sampleCounts } from "@/lib/quantum/engine";
import {
  builtinBlock,
  decodeShareLink,
  encodeShareLink,
  flattenCircuit,
  createDocument,
  normalizeGate,
  parseDocument,
} from "@/lib/quantum/circuit";
import { gateMatrix, GATE_INFO, type PrimitiveGate } from "@/lib/quantum/gates";
import { evaluateExpression, expressionSymbols } from "@/lib/quantum/expr";
import {
  allQubitReports,
  circuitUnitary,
  expectation,
  parseObservable,
  statePurity,
  unitaryFidelity,
} from "@/lib/quantum/analysis";

/* ---------------- independent reference (dense matrices) ---------------- */

type C = [number, number];
const cm = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const ca = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];

/** Build the full 2^n operator for one op by enumerating basis states. */
function fullOperator(n: number, op: PrimitiveOp): C[][] {
  const dim = 1 << n;
  const m = gateMatrix(op.gate as PrimitiveGate, op.params ?? []);
  const targets = op.target2 !== undefined ? [op.qubit, op.target2] : [op.qubit];
  const k = targets.length;
  const size = 1 << k;
  const bit = (i: number, q: number) => (i >> (n - 1 - q)) & 1;
  const out: C[][] = Array.from({ length: dim }, () => Array.from({ length: dim }, () => [0, 0] as C));

  for (let col = 0; col < dim; col++) {
    const controlsOn = (op.controls ?? []).every((q) => bit(col, q) === 1);
    if (!controlsOn) {
      out[col][col] = [1, 0];
      continue;
    }
    let local = 0;
    targets.forEach((q) => (local = (local << 1) | bit(col, q)));
    for (let r = 0; r < size; r++) {
      let row = col;
      targets.forEach((q, idx) => {
        const b = (r >> (k - 1 - idx)) & 1;
        const mask = 1 << (n - 1 - q);
        row = b ? row | mask : row & ~mask;
      });
      out[row][col] = [m[(r * size + local) * 2], m[(r * size + local) * 2 + 1]];
    }
  }
  return out;
}

function referenceState(n: number, ops: PrimitiveOp[]): C[] {
  let state: C[] = Array.from({ length: 1 << n }, (_, i) => (i === 0 ? [1, 0] : [0, 0]) as C);
  for (const op of ops) {
    const U = fullOperator(n, op);
    state = U.map((row) => row.reduce<C>((acc, value, j) => ca(acc, cm(value, state[j])), [0, 0]));
  }
  return state;
}

function vectorOf(result: ReturnType<typeof simulate>): C[] {
  const b = result.branches[0];
  return Array.from(b.re, (re, i) => [re, b.im[i]] as C);
}

function expectClose(a: C[], b: C[], tol = 1e-9) {
  expect(a.length).toBe(b.length);
  a.forEach((value, i) => {
    expect(Math.abs(value[0] - b[i][0])).toBeLessThan(tol);
    expect(Math.abs(value[1] - b[i][1])).toBeLessThan(tol);
  });
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const UNITARY_GATES = (Object.keys(GATE_INFO) as PrimitiveGate[]).filter(
  (g) => GATE_INFO[g].unitary,
);

function randomCircuit(n: number, length: number, rand: () => number): PrimitiveOp[] {
  const ops: PrimitiveOp[] = [];
  for (let i = 0; i < length; i++) {
    const gate = UNITARY_GATES[Math.floor(rand() * UNITARY_GATES.length)];
    const info = GATE_INFO[gate];
    const qubits = Array.from({ length: n }, (_, q) => q).sort(() => rand() - 0.5);
    const op: PrimitiveOp = { id: `r${i}`, gate, qubit: qubits[0], column: i };
    let used = 1;
    if (info.targets === 2) op.target2 = qubits[used++];
    const controls = Math.floor(rand() * Math.min(3, n - used + 1));
    if (controls) op.controls = qubits.slice(used, used + controls);
    if (info.params.length) op.params = info.params.map(() => (rand() - 0.5) * 4 * Math.PI);
    ops.push(op);
  }
  return ops;
}

/* --------------------------------- tests -------------------------------- */

describe("quantum engine: unitary gates", () => {
  it("matches the dense reference on random circuits with controls and params", () => {
    const rand = seeded(7);
    for (let trial = 0; trial < 40; trial++) {
      const n = 2 + (trial % 3);
      const ops = randomCircuit(n, 12, rand);
      expectClose(vectorOf(simulate(n, ops)), referenceState(n, ops));
    }
  });

  it("density mode agrees with statevector mode without noise", () => {
    const rand = seeded(11);
    for (let trial = 0; trial < 10; trial++) {
      const n = 3;
      const ops = randomCircuit(n, 10, rand);
      const vec = simulate(n, ops).probabilities;
      const den = simulate(n, ops, { forceDensity: true }).probabilities;
      vec.forEach((p, i) => expect(Math.abs(p - den[i])).toBeLessThan(1e-9));
    }
  });

  it("Toffoli truth table", () => {
    for (let input = 0; input < 8; input++) {
      const prep: PrimitiveOp[] = [0, 1, 2]
        .filter((q) => input & (1 << (2 - q)))
        .map((q, i) => ({ id: `p${i}`, gate: "X", qubit: q, column: i }));
      const result = simulate(3, [...prep, { id: "t", gate: "X", qubit: 2, column: 9, controls: [0, 1] }]);
      const expected = (input & 0b110) === 0b110 ? input ^ 1 : input;
      expect(result.probabilities[expected]).toBeCloseTo(1, 10);
    }
  });

  it("QFT block equals the DFT matrix and QFT·QFT† = I", () => {
    const n = 3;
    const qft = builtinBlock("qft", n);
    const flat = flattenCircuit([{ id: "b", gate: "BLOCK", blockId: qft.id, qubit: 0, column: 0 }], [qft]);
    const U = circuitUnitary(n, flat)!;
    const dim = 1 << n;
    const dft: Complex[][] = Array.from({ length: dim }, (_, r) =>
      Array.from({ length: dim }, (_, c) => ({
        re: Math.cos((2 * Math.PI * r * c) / dim) / Math.sqrt(dim),
        im: Math.sin((2 * Math.PI * r * c) / dim) / Math.sqrt(dim),
      })),
    );
    expect(unitaryFidelity(U, dft)).toBeCloseTo(1, 9);

    const roundTrip = flattenCircuit(
      [
        { id: "a", gate: "BLOCK", blockId: qft.id, qubit: 0, column: 0 },
        { id: "b", gate: "BLOCK", blockId: qft.id, qubit: 0, column: 1, inverse: true },
      ],
      [qft],
    );
    const identity = Array.from({ length: dim }, (_, r) =>
      Array.from({ length: dim }, (_, c) => ({ re: r === c ? 1 : 0, im: 0 })),
    );
    expect(unitaryFidelity(circuitUnitary(n, roundTrip)!, identity)).toBeCloseTo(1, 9);
  });

  it("controlled blocks add the control to every inner gate", () => {
    const diffuser = builtinBlock("grover-diffuser", 2);
    const flat = flattenCircuit(
      [{ id: "b", gate: "BLOCK", blockId: diffuser.id, qubit: 1, column: 0, controls: [0] }],
      [diffuser],
    );
    expect(flat.every((op) => op.controls?.includes(0))).toBe(true);
    // Control is |0⟩, so nothing happens.
    expect(simulate(3, flat).probabilities[0]).toBeCloseTo(1, 10);
  });

  it("3-qubit Grover finds the marked state", () => {
    const n = 3;
    const oracle = builtinBlock("phase-oracle", n, ["101"]);
    const diffuser = builtinBlock("grover-diffuser", n);
    const ops: CircuitGate[] = [0, 1, 2].map((q) => ({ id: `h${q}`, gate: "H", qubit: q, column: 0 }));
    let column = 1;
    for (let k = 0; k < 2; k++) {
      ops.push({ id: `o${k}`, gate: "BLOCK", blockId: oracle.id, qubit: 0, column: column++ });
      ops.push({ id: `d${k}`, gate: "BLOCK", blockId: diffuser.id, qubit: 0, column: column++ });
    }
    const result = simulate(n, flattenCircuit(ops, [oracle, diffuser]));
    expect(result.probabilities[0b101]).toBeGreaterThan(0.94);
  });
});

describe("quantum engine: measurement, reset and classical control", () => {
  it("teleports an arbitrary state using mid-circuit measurement and conditions", () => {
    const theta = 1.1;
    const phi = 0.7;
    const ops: PrimitiveOp[] = [
      { id: "a", gate: "RY", qubit: 0, column: 0, params: [theta] },
      { id: "b", gate: "RZ", qubit: 0, column: 1, params: [phi] },
      { id: "c", gate: "H", qubit: 1, column: 2 },
      { id: "d", gate: "X", qubit: 2, column: 3, controls: [1] },
      { id: "e", gate: "X", qubit: 1, column: 4, controls: [0] },
      { id: "f", gate: "H", qubit: 0, column: 5 },
      { id: "g", gate: "M", qubit: 0, column: 6 },
      { id: "h", gate: "M", qubit: 1, column: 7 },
      { id: "i", gate: "X", qubit: 2, column: 8, condition: { qubit: 1, value: 1 } },
      { id: "j", gate: "Z", qubit: 2, column: 9, condition: { qubit: 0, value: 1 } },
    ];
    const result = simulate(3, ops);
    expect(result.collapsed).toBe(true);
    const report = allQubitReports(result)[2];
    // Expected Bloch vector of RZ(phi) RY(theta)|0⟩
    expect(report.bloch.z).toBeCloseTo(Math.cos(theta), 8);
    expect(report.bloch.x).toBeCloseTo(Math.sin(theta) * Math.cos(phi), 8);
    expect(report.bloch.y).toBeCloseTo(Math.sin(theta) * Math.sin(phi), 8);
    // Classical register is uniformly random.
    Object.values(result.classical).forEach((p) => expect(p).toBeCloseTo(0.25, 8));
  });

  it("reset returns a qubit to |0⟩ and lets an ancilla be reused", () => {
    const ops: PrimitiveOp[] = [
      { id: "a", gate: "H", qubit: 0, column: 0 },
      { id: "b", gate: "X", qubit: 1, column: 1, controls: [0] },
      { id: "c", gate: "RESET", qubit: 1, column: 2 },
    ];
    const result = simulate(2, ops);
    expect(result.probabilities[0b00]).toBeCloseTo(0.5, 10);
    expect(result.probabilities[0b10]).toBeCloseTo(0.5, 10);
    const density = simulate(2, ops, { forceDensity: true });
    expect(density.probabilities[0b00]).toBeCloseTo(0.5, 10);
    expect(density.probabilities[0b10]).toBeCloseTo(0.5, 10);
  });
});

describe("quantum engine: noise", () => {
  const noiseless = { depolarizing1q: 0, depolarizing2q: 0, amplitudeDamping: 0, phaseDamping: 0, readout: 0 };

  it("depolarizing after X mixes towards I/2", () => {
    const result = simulate(1, [{ id: "x", gate: "X", qubit: 0, column: 0 }], {
      noise: { ...noiseless, depolarizing1q: 0.2 },
    });
    expect(result.mode).toBe("density");
    expect(result.probabilities[1]).toBeCloseTo(0.9, 10);
    expect(statePurity(result)).toBeLessThan(1);
  });

  it("amplitude damping decays |1⟩ with probability γ", () => {
    const result = simulate(1, [{ id: "x", gate: "X", qubit: 0, column: 0 }], {
      noise: { ...noiseless, amplitudeDamping: 0.3 },
    });
    expect(result.probabilities[1]).toBeCloseTo(0.7, 10);
  });

  it("phase damping shrinks coherence but not populations", () => {
    const result = simulate(1, [{ id: "h", gate: "H", qubit: 0, column: 0 }], {
      noise: { ...noiseless, phaseDamping: 0.36 },
    });
    const report = allQubitReports(result)[0];
    expect(result.probabilities[0]).toBeCloseTo(0.5, 10);
    expect(report.bloch.x).toBeCloseTo(Math.sqrt(1 - 0.36), 8);
  });

  it("trajectory mode approximates density mode for larger registers", () => {
    const ops: PrimitiveOp[] = [{ id: "x", gate: "X", qubit: 0, column: 0 }];
    const result = simulate(9, ops, {
      noise: { ...noiseless, amplitudeDamping: 0.3 },
      random: seeded(3),
      trajectories: 2000,
    });
    expect(result.mode).toBe("trajectory");
    expect(result.approximate).toBe(true);
    expect(result.probabilities[1 << 8]).toBeGreaterThan(0.65);
    expect(result.probabilities[1 << 8]).toBeLessThan(0.75);
  });

  it("readout error flips sampled bits", () => {
    const counts = sampleCounts([0, 1], 1, 20000, 0.1, seeded(5));
    expect(counts["0"] / 20000).toBeGreaterThan(0.08);
    expect(counts["0"] / 20000).toBeLessThan(0.12);
  });
});

describe("observables and analysis", () => {
  it("Bell state correlations", () => {
    const result = simulate(2, [
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "c", gate: "X", qubit: 1, column: 1, controls: [0] },
    ]);
    expect(expectation(result, parseObservable("Z0 Z1", 2))).toBeCloseTo(1, 10);
    expect(expectation(result, parseObservable("X0 X1", 2))).toBeCloseTo(1, 10);
    expect(expectation(result, parseObservable("Y0 Y1", 2))).toBeCloseTo(-1, 10);
    expect(expectation(result, parseObservable("ZZ - 0.5 Z0", 2))).toBeCloseTo(1, 10);
    const reports = allQubitReports(result);
    expect(reports[0].entropy).toBeCloseTo(1, 8);
    expect(reports[0].length).toBeCloseTo(0, 8);
  });

  it("density-mode expectation equals vector-mode expectation", () => {
    const ops = randomCircuit(3, 10, seeded(21));
    const terms = parseObservable("0.3 X0 Y1 - Z2 + 0.7 Y0 Y2", 3);
    const a = expectation(simulate(3, ops), terms);
    const b = expectation(simulate(3, ops, { forceDensity: true }), terms);
    expect(a).toBeCloseTo(b, 9);
  });
});

describe("expressions, documents and legacy circuits", () => {
  it("evaluates angle expressions safely", () => {
    expect(evaluateExpression("pi/4")).toBeCloseTo(Math.PI / 4);
    expect(evaluateExpression("2*theta - 1", { theta: 3 })).toBe(5);
    expect(evaluateExpression("2pi")).toBeCloseTo(2 * Math.PI);
    expect(evaluateExpression("-(pi/2)")).toBeCloseTo(-Math.PI / 2);
    expect(evaluateExpression("acos(1/3)")).toBeCloseTo(Math.acos(1 / 3));
    expect(() => evaluateExpression("alert(1)")).toThrow();
    expect(() => evaluateExpression("theta")).toThrow();
    expect(expressionSymbols("2*gamma + beta - pi")).toEqual(["gamma", "beta"]);
  });

  it("normalises v1 CNOT / CZ / SWAP", () => {
    expect(normalizeGate({ id: "a", gate: "CNOT", qubit: 1, column: 0, controlQubit: 0 })).toMatchObject({ gate: "X", controls: [0] });
    expect(normalizeGate({ id: "a", gate: "CZ", qubit: 1, column: 0, controlQubit: 0 })).toMatchObject({ gate: "Z", controls: [0] });
    expect(normalizeGate({ id: "a", gate: "SWAP", qubit: 1, column: 0, controlQubit: 0 })).toMatchObject({ gate: "SWAP", target2: 0 });
    const v1 = parseDocument({ version: 1, type: "QuantumLearn Circuit", qubits: 2, circuit: [
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "c", gate: "CNOT", qubit: 1, column: 1, controlQubit: 0 },
    ] });
    expect(simulate(2, flattenCircuit(v1.ops)).probabilities[3]).toBeCloseTo(0.5);
  });

  it("share links round-trip", () => {
    const qft = builtinBlock("qft", 3);
    const doc = createDocument(3, [
      { id: "a", gate: "RY", qubit: 0, column: 0, params: ["theta"] },
      { id: "b", gate: "BLOCK", qubit: 0, column: 1, blockId: qft.id, inverse: true },
    ], { blocks: [qft], params: { theta: 0.4 }, observable: "Z0" });
    const back = decodeShareLink(encodeShareLink(doc));
    expect(back.qubits).toBe(3);
    expect(back.params.theta).toBe(0.4);
    const a = simulate(3, flattenCircuit(doc.ops, doc.blocks, doc.params)).probabilities;
    const b = simulate(3, flattenCircuit(back.ops, back.blocks, back.params)).probabilities;
    a.forEach((p, i) => expect(p).toBeCloseTo(b[i], 12));
  });
});

describe("exact spectrum", () => {
  it("finds the H2 ground energy and simple spectra", async () => {
    const { observableSpectrum } = await import("@/lib/quantum/analysis");
    const { H2_HAMILTONIAN, H2_GROUND_ENERGY } = await import("@/lib/quantum/templates");
    expect(observableSpectrum(parseObservable(H2_HAMILTONIAN, 2), 2)![0]).toBeCloseTo(H2_GROUND_ENERGY, 8);
    expect(observableSpectrum(parseObservable("X0 X1 + Y0 Y1 + Z0 Z1", 2), 2)).toEqual([
      expect.closeTo(-3), expect.closeTo(1), expect.closeTo(1), expect.closeTo(1),
    ]);
  });
});
