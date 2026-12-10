import { describe, expect, it } from "vitest";

import type { CircuitGate, Complex } from "@/lib/quantum/types";
import { flattenCircuit } from "@/lib/quantum/circuit";
import { simulate } from "@/lib/quantum/engine";
import { allQubitReports, circuitUnitary, unitaryFidelity } from "@/lib/quantum/analysis";
import { exportQasm2, exportQasm3, importQasm } from "@/lib/quantum/qasm";
import { zyz } from "@/lib/quantum/decompose";
import { generateCirqCode, generatePennyLaneCode, generateQiskitCode } from "@/lib/quantum/codegen";
import { validateCircuit } from "@/lib/quantum/validation";
import { validateWireCircuit } from "@/lib/quantum/wire";
import { parseComplex, textToMatrix } from "@/components/quantum-lab/lab/MatrixEditor";

const R = Math.SQRT1_2;
const c = (re: number, im = 0): Complex => ({ re, im });

/** Unitary of a list of ops on n qubits (columns assigned in order). */
function unitaryOf(n: number, ops: Array<Omit<CircuitGate, "id" | "column">>) {
  const circuit = ops.map((op, i) => ({ ...op, id: `g${i}`, column: i }) as CircuitGate);
  return circuitUnitary(n, flattenCircuit(circuit))!;
}

const same = (a: Complex[][], b: Complex[][]) => expect(unitaryFidelity(a, b)).toBeCloseTo(1, 9);

/** Exact comparison including global phase. */
function exactlyEqual(a: Complex[][], b: Complex[][]) {
  a.forEach((row, r) => row.forEach((v, k) => {
    expect(v.re).toBeCloseTo(b[r][k].re, 9);
    expect(v.im).toBeCloseTo(b[r][k].im, 9);
  }));
}

describe("new gates", () => {
  it("iSWAP matches its definition", () => {
    exactlyEqual(unitaryOf(2, [{ gate: "ISWAP", qubit: 0, target2: 1 }]), [
      [c(1), c(0), c(0), c(0)],
      [c(0), c(0), c(0, 1), c(0)],
      [c(0), c(0, 1), c(0), c(0)],
      [c(0), c(0), c(0), c(1)],
    ]);
  });

  it("ECR = (X⊗I − Y⊗X)/√2 and is its own inverse", () => {
    exactlyEqual(unitaryOf(2, [{ gate: "ECR", qubit: 0, target2: 1 }]), [
      [c(0), c(0), c(R), c(0, R)],
      [c(0), c(0), c(0, R), c(R)],
      [c(R), c(0, -R), c(0), c(0)],
      [c(0, -R), c(R), c(0), c(0)],
    ]);
    const twice = unitaryOf(2, [{ gate: "ECR", qubit: 0, target2: 1 }, { gate: "ECR", qubit: 0, target2: 1 }]);
    exactlyEqual(twice, [[c(1), c(0), c(0), c(0)], [c(0), c(1), c(0), c(0)], [c(0), c(0), c(1), c(0)], [c(0), c(0), c(0), c(1)]]);
  });

  it("global phase alone is invisible but controlled it is a phase gate", () => {
    const g = unitaryOf(1, [{ gate: "GPHASE", qubit: 0, params: [0.7] }]);
    exactlyEqual(g, [[c(Math.cos(0.7), Math.sin(0.7)), c(0)], [c(0), c(Math.cos(0.7), Math.sin(0.7))]]);
    exactlyEqual(
      unitaryOf(2, [{ gate: "GPHASE", qubit: 1, params: [0.7], controls: [0] }]),
      unitaryOf(2, [{ gate: "P", qubit: 0, params: [0.7] }]),
    );
  });

  it("custom matrices apply exactly, with controls, and invert", () => {
    const m: Array<[number, number]> = [[R, 0], [0, R], [0, R], [R, 0]]; // √X up to phase
    const u = unitaryOf(2, [{ gate: "MATRIX", qubit: 1, matrix: m, controls: [0] }]);
    expect(u[2][2].re).toBeCloseTo(R);
    expect(u[2][3].im).toBeCloseTo(R);
    expect(u[0][0].re).toBeCloseTo(1);
    const identity = unitaryOf(1, [{ gate: "MATRIX", qubit: 0, matrix: m }]);
    // block inverse uses the conjugate transpose
    const blockOps: CircuitGate[] = [{ id: "a", gate: "MATRIX", qubit: 0, column: 0, matrix: m }];
    const block = { id: "b", name: "B", size: 1, ops: blockOps };
    const roundTrip = circuitUnitary(1, flattenCircuit([
      { id: "x", gate: "BLOCK", blockId: "b", qubit: 0, column: 0 },
      { id: "y", gate: "BLOCK", blockId: "b", qubit: 0, column: 1, inverse: true },
    ], [block]))!;
    exactlyEqual(roundTrip, [[c(1), c(0)], [c(0), c(1)]]);
    expect(identity.length).toBe(2);
  });

  it("non-unitary matrices are rejected by the validator and the server", () => {
    const bad: Array<[number, number]> = [[1, 0], [1, 0], [0, 0], [1, 0]];
    const v = validateCircuit(1, 8, [{ id: "a", gate: "MATRIX", qubit: 0, column: 0, matrix: bad }]);
    expect(v.valid).toBe(false);
    const wire = validateWireCircuit([{ id: "a", gate: "MATRIX", qubit: 0, column: 0, matrix: bad }], 1, null);
    expect(wire.ok).toBe(false);
  });
});

describe("open controls and measurement bases", () => {
  it("an open control fires on |0⟩", () => {
    const result = simulate(2, flattenCircuit([{ id: "x", gate: "X", qubit: 1, column: 0, negControls: [0] }]));
    expect(result.probabilities[0b01]).toBeCloseTo(1, 10);
    const off = simulate(2, flattenCircuit([
      { id: "a", gate: "X", qubit: 0, column: 0 },
      { id: "x", gate: "X", qubit: 1, column: 1, negControls: [0] },
    ]));
    expect(off.probabilities[0b10]).toBeCloseTo(1, 10);
  });

  it("measuring |+⟩ in the X basis always gives 0 and leaves |+⟩", () => {
    const result = simulate(1, flattenCircuit([
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "m", gate: "M", qubit: 0, column: 1, basis: "X" },
    ]));
    expect(result.classical["0"]).toBeCloseTo(1, 10);
    expect(allQubitReports(result)[0].bloch.x).toBeCloseTo(1, 10);
  });

  it("measuring |+i⟩ in the Y basis always gives 0", () => {
    const result = simulate(1, flattenCircuit([
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "s", gate: "S", qubit: 0, column: 1 },
      { id: "m", gate: "M", qubit: 0, column: 2, basis: "Y" },
    ]));
    expect(result.classical["0"]).toBeCloseTo(1, 10);
    expect(allQubitReports(result)[0].bloch.y).toBeCloseTo(1, 10);
  });
});

describe("multi-bit classical conditions", () => {
  it("teleportation with one combined 2-bit correction table", () => {
    const theta = 0.9;
    const ops: CircuitGate[] = [
      { id: "a", gate: "RY", qubit: 0, column: 0, params: [theta] },
      { id: "b", gate: "H", qubit: 1, column: 1 },
      { id: "c", gate: "X", qubit: 2, column: 2, controls: [1] },
      { id: "d", gate: "X", qubit: 1, column: 3, controls: [0] },
      { id: "e", gate: "H", qubit: 0, column: 4 },
      { id: "f", gate: "M", qubit: 0, column: 5 },
      { id: "g", gate: "M", qubit: 1, column: 5 },
      // c0 c1 = 01 → X, 10 → Z, 11 → ZX
      { id: "h", gate: "X", qubit: 2, column: 6, condition: { qubits: [0, 1], value: 0b01 } },
      { id: "i", gate: "Z", qubit: 2, column: 7, condition: { qubits: [0, 1], value: 0b10 } },
      { id: "j", gate: "X", qubit: 2, column: 8, condition: { qubits: [0, 1], value: 0b11 } },
      { id: "k", gate: "Z", qubit: 2, column: 9, condition: { qubits: [0, 1], value: 0b11 } },
    ];
    expect(validateCircuit(3, 12, ops).errors).toEqual([]);
    const report = allQubitReports(simulate(3, flattenCircuit(ops)))[2];
    expect(report.bloch.z).toBeCloseTo(Math.cos(theta), 8);
    expect(report.bloch.x).toBeCloseTo(Math.sin(theta), 8);
  });
});

describe("QASM with the new features", () => {
  const circuit: CircuitGate[] = [
    { id: "a", gate: "H", qubit: 0, column: 0 },
    { id: "b", gate: "ISWAP", qubit: 0, target2: 1, column: 1 },
    { id: "c", gate: "ECR", qubit: 1, target2: 2, column: 2 },
    { id: "d", gate: "MATRIX", qubit: 2, column: 3, matrix: [[0.6, 0], [0, 0.8], [0, 0.8], [0.6, 0]] },
    { id: "e", gate: "X", qubit: 0, column: 4, negControls: [2] },
    { id: "f", gate: "ISWAP", qubit: 1, target2: 2, column: 5, controls: [0] },
    { id: "g", gate: "GPHASE", qubit: 0, column: 6, params: [0.4], controls: [1] },
  ];

  it("the decompositions reproduce the exact unitary (QASM 3 round trip)", () => {
    const original = circuitUnitary(3, flattenCircuit(circuit))!;
    const back = importQasm(exportQasm3(3, circuit));
    same(circuitUnitary(3, flattenCircuit(back.ops))!, original);
    const back2 = importQasm(exportQasm2(3, circuit));
    same(circuitUnitary(3, flattenCircuit(back2.ops))!, original);
  });

  it("ZYZ decomposition is exact for random unitaries", () => {
    for (let k = 0; k < 20; k++) {
      const a = Math.random() * 6, b = Math.random() * 6, d = Math.random() * 6, g = Math.random() * 6;
      const u = unitaryOf(1, [{ gate: "U", qubit: 0, params: [a, b, d] }, { gate: "GPHASE", qubit: 0, params: [g] }]);
      const entries = u.flatMap((row) => row.map((v) => [v.re, v.im] as [number, number]));
      const { theta, phi, lambda, phase } = zyz(entries);
      exactlyEqual(unitaryOf(1, [{ gate: "U", qubit: 0, params: [theta, phi, lambda] }, { gate: "GPHASE", qubit: 0, params: [phase] }]), u);
    }
  });

  it("multi-bit conditions export to QASM 3 and import back", () => {
    const dyn: CircuitGate[] = [
      { id: "a", gate: "H", qubit: 0, column: 0 },
      { id: "b", gate: "H", qubit: 1, column: 0 },
      { id: "c", gate: "M", qubit: 0, column: 1 },
      { id: "d", gate: "M", qubit: 1, column: 1 },
      { id: "e", gate: "X", qubit: 2, column: 2, condition: { qubits: [0, 1], value: 0b10 } },
    ];
    const qasm = exportQasm3(3, dyn);
    expect(qasm).toContain("c[0] == 1 && c[1] == 0");
    const back = importQasm(qasm);
    const a = simulate(3, flattenCircuit(dyn)).probabilities;
    const b = simulate(3, flattenCircuit(back.ops)).probabilities;
    a.forEach((p, i) => expect(p).toBeCloseTo(b[i], 10));
    expect(() => exportQasm2(3, dyn)).toThrow(/OpenQASM 3/);
  });

  it("imports negctrl, iswap, ecr and gphase", () => {
    const qasm = `OPENQASM 3.0; include "stdgates.inc"; qubit[2] q; negctrl @ x q[0], q[1]; iswap q[0], q[1]; ecr q[0], q[1]; gphase(pi/3); inv @ iswap q[0], q[1];`;
    const back = importQasm(qasm);
    const expected = unitaryOf(2, [
      { gate: "X", qubit: 1, negControls: [0] },
      { gate: "ISWAP", qubit: 0, target2: 1 },
      { gate: "ECR", qubit: 0, target2: 1 },
      { gate: "GPHASE", qubit: 0, params: [Math.PI / 3] },
      { gate: "ISWAP", qubit: 0, target2: 1 },
    ]);
    // inv @ iswap undoes the earlier iswap, so compare with that removed:
    const withoutPair = unitaryOf(2, [
      { gate: "X", qubit: 1, negControls: [0] },
      { gate: "ISWAP", qubit: 0, target2: 1 },
      { gate: "ECR", qubit: 0, target2: 1 },
      { gate: "GPHASE", qubit: 0, params: [Math.PI / 3] },
    ]);
    expect(expected.length).toBe(4);
    const imported = circuitUnitary(2, flattenCircuit(back.ops))!;
    // imported = iSWAP† · (rest), so imported · iSWAP-applied-last differs; check via fidelity with explicit inverse:
    const explicit = unitaryOf(2, [
      { gate: "X", qubit: 1, negControls: [0] },
      { gate: "ISWAP", qubit: 0, target2: 1 },
      { gate: "ECR", qubit: 0, target2: 1 },
      { gate: "GPHASE", qubit: 0, params: [Math.PI / 3] },
      { gate: "MATRIX2", qubit: 0, target2: 1, matrix: [[1, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, -1], [0, 0], [0, 0], [0, -1], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [1, 0]] },
    ]);
    exactlyEqual(imported, explicit);
    expect(withoutPair.length).toBe(4);
  });

  it("SDK code mentions the new gates", () => {
    expect(generateQiskitCode(3, circuit)).toContain("qc.iswap");
    expect(generateQiskitCode(3, circuit)).toContain("UnitaryGate");
    expect(generateCirqCode(3, circuit)).toContain("cirq.ISWAP");
    expect(generatePennyLaneCode(3, circuit)).toContain("qml.ECR");
  });
});

describe("matrix text entry", () => {
  it("parses complex expressions", () => {
    expect(parseComplex("1/sqrt(2)")[0]).toBeCloseTo(R);
    expect(parseComplex("-i/sqrt(2)")[1]).toBeCloseTo(-R);
    expect(parseComplex("0.5+0.5i")).toEqual([0.5, 0.5]);
    expect(parseComplex("2*i")).toEqual([0, 2]);
    expect(parseComplex("i")).toEqual([0, 1]);
    const p = parseComplex("exp(i*pi/4)");
    expect(p[0]).toBeCloseTo(R);
    expect(p[1]).toBeCloseTo(R);
    expect(parseComplex("cos(pi/3)")[0]).toBeCloseTo(0.5);
    expect(() => parseComplex("foo")).toThrow();
  });

  it("parses a whole matrix", () => {
    const m = textToMatrix("1/sqrt(2), 1/sqrt(2)\n1/sqrt(2), -1/sqrt(2)", 2);
    expect(m[3][0]).toBeCloseTo(-R);
    expect(() => textToMatrix("1, 0", 2)).toThrow(/2 rows/);
  });
});

describe("entanglement analysis", () => {
  it("concurrence and mutual information of standard states", async () => {
    const { pairEntanglement, densityMatrix, concurrence, reducedDensity } = await import("@/lib/quantum/analysis");
    const bell = simulate(2, flattenCircuit([
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "c", gate: "X", qubit: 1, column: 1, controls: [0] },
    ]));
    const [pair] = pairEntanglement(bell);
    expect(pair.concurrence).toBeCloseTo(1, 6);
    expect(pair.mutualInformation).toBeCloseTo(2, 6);

    const product = simulate(2, flattenCircuit([{ id: "h", gate: "H", qubit: 0, column: 0 }, { id: "y", gate: "RY", qubit: 1, column: 0, params: [0.7] }]));
    expect(pairEntanglement(product)[0].concurrence).toBeCloseTo(0, 6);
    expect(pairEntanglement(product)[0].mutualInformation).toBeCloseTo(0, 6);

    // GHZ: any two qubits are classically correlated but not entangled.
    const ghz = simulate(3, flattenCircuit([
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "c", gate: "X", qubit: 1, column: 1, controls: [0] },
      { id: "d", gate: "X", qubit: 2, column: 2, controls: [1] },
    ]));
    for (const p of pairEntanglement(ghz)) {
      expect(p.concurrence).toBeCloseTo(0, 6);
      expect(p.mutualInformation).toBeCloseTo(1, 6);
    }

    // Partially entangled: cos(t)|00> + sin(t)|11>, C = sin(2t)
    const t = 0.4;
    const partial = simulate(2, flattenCircuit([
      { id: "y", gate: "RY", qubit: 0, column: 0, params: [2 * t] },
      { id: "c", gate: "X", qubit: 1, column: 1, controls: [0] },
    ]));
    expect(concurrence(reducedDensity(partial, [0, 1]))).toBeCloseTo(Math.sin(2 * t), 6);

    // Werner-like mixture via noise reduces concurrence below 1.
    const noisy = simulate(2, flattenCircuit([
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "c", gate: "X", qubit: 1, column: 1, controls: [0] },
    ]), { noise: { depolarizing1q: 0, depolarizing2q: 0.2, amplitudeDamping: 0, phaseDamping: 0, readout: 0 } });
    const cn = pairEntanglement(noisy)[0].concurrence;
    expect(cn).toBeGreaterThan(0.3);
    expect(cn).toBeLessThan(1);

    const rho = densityMatrix(bell)!;
    expect(rho.re[0]).toBeCloseTo(0.5);
    expect(rho.re[3]).toBeCloseTo(0.5);
  });
});

describe("gradients and shot noise", () => {
  it("parameter-shift equals the finite-difference gradient (VQE and QAOA)", async () => {
    const { gradient, sampledExpectation } = await import("@/lib/quantum/gradients");
    const { getTemplate } = await import("@/lib/quantum/templates");
    const { parseObservable, expectation } = await import("@/lib/quantum/analysis");
    const { minimize } = await import("@/lib/quantum/optimizer");

    for (const id of ["vqe-h2", "qaoa-maxcut"]) {
      const doc = structuredClone(getTemplate(id)!.document);
      const names = Object.keys(doc.params);
      names.forEach((n, i) => (doc.params[n] = 0.3 + 0.2 * i));
      const terms = parseObservable(doc.observable!, doc.qubits);
      const f = (params: Record<string, number>) => expectation(simulate(doc.qubits, flattenCircuit(doc.ops, doc.blocks, params)), terms);
      const g = gradient({ doc, terms }, names, doc.params);
      for (const entry of g) {
        const h = 1e-5;
        const fd = (f({ ...doc.params, [entry.name]: doc.params[entry.name] + h }) - f({ ...doc.params, [entry.name]: doc.params[entry.name] - h })) / (2 * h);
        expect(entry.value, `${id}:${entry.name}`).toBeCloseTo(fd, 6);
        expect(entry.method).toBe("parameter-shift");
      }
    }

    // Parameter-shift Adam reaches the H2 ground state.
    const vqe = getTemplate("vqe-h2")!.document;
    const terms = parseObservable(vqe.observable!, 2);
    const names = Object.keys(vqe.params);
    const asParams = (x: number[]) => Object.fromEntries(names.map((n, i) => [n, x[i]]));
    const best = minimize("param-shift", (x) => expectation(simulate(2, flattenCircuit(vqe.ops, vqe.blocks, asParams(x))), terms), [0.1, 0.2, 0.3, 0.4], {
      maxIterations: 400,
      gradient: (x: number[]) => {
        const g = gradient({ doc: vqe, terms }, names, asParams(x));
        return { gradient: g.map((e) => e.value), evaluations: g.reduce((s, e) => s + e.evaluations, 0) };
      },
    } as Parameters<typeof minimize>[3]);
    expect(best.value).toBeLessThan(-1.85);

    // Shot estimates converge to the exact value.
    const exact = [{ coefficient: 0.5, value: 0.3, identity: false }, { coefficient: -1, value: 0, identity: true }];
    const estimate = sampledExpectation(exact, 1_000_000);
    expect(estimate).toBeCloseTo(0.5 * 0.3 - 1, 2);
  });
});

describe("teacher assignments, lesson links and diagrams", () => {
  it("assignment links round-trip and check against the model solution", async () => {
    const { createAssignment, encodeAssignment, decodeAssignment, assignmentToChallenge } = await import("@/lib/quantum/assignments");
    const { challengeDocument, checkChallenge } = await import("@/lib/quantum/challenges");
    const { createDocument } = await import("@/lib/quantum/circuit");

    const teacher = createDocument(3, [
      { id: "h", gate: "H", qubit: 0, column: 0 },
      { id: "c", gate: "X", qubit: 1, column: 1, controls: [0] },
      { id: "d", gate: "X", qubit: 2, column: 2, controls: [1] },
    ], { name: "GHZ" });

    for (const check of ["state", "distribution", "unitary"] as const) {
      const a = createAssignment(teacher, { title: "GHZ", goal: "Make GHZ", check, startColumns: 0, hints: ["H first"], explanation: "", showSolution: true });
      const back = decodeAssignment(encodeAssignment(a));
      const challenge = assignmentToChallenge(back, "assignment-x");
      const empty = checkChallenge(challenge, challengeDocument(challenge));
      expect(empty.passed, check).toBe(false);

      const student = { ...challengeDocument(challenge), ops: teacher.ops.map((op) => ({ ...op, id: `s-${op.id}` })) };
      const result = checkChallenge(challenge, student);
      expect(result.problems, check).toEqual([]);
    }

    // Locked starting columns are carried over.
    const withStart = createAssignment(teacher, { title: "t", goal: "", check: "state", startColumns: 1, hints: [], explanation: "", showSolution: false });
    const challenge = assignmentToChallenge(decodeAssignment(encodeAssignment(withStart)), "assignment-y");
    expect(challenge.lockStart).toBe(true);
    expect(challengeDocument(challenge).ops[0].id).toBe("locked-0");

    expect(() => decodeAssignment("not-base64!!")).toThrow();
  });

  it("suggests lab templates for lessons", async () => {
    const { labLinksForLesson } = await import("@/lib/quantum/lesson-lab-links");
    expect(labLinksForLesson("grover", "Grover's search").map((l) => l.id)).toContain("grover-3");
    expect(labLinksForLesson("teleportation").map((l) => l.id)[0]).toBe("teleportation");
    expect(labLinksForLesson("course-overview", "Welcome")).toEqual([]);
  });

  it("draws SVG and quantikz diagrams", async () => {
    const { circuitSvg, circuitQuantikz } = await import("@/lib/quantum/diagram");
    const { getTemplate } = await import("@/lib/quantum/templates");
    for (const id of ["teleportation", "shor-15", "qaoa-maxcut", "swap-test"]) {
      const doc = getTemplate(id)!.document;
      const svg = circuitSvg(doc, "light");
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).not.toContain("undefined");
      const tex = circuitQuantikz(doc);
      expect(tex).toContain(String.raw`\begin{quantikz}`);
      expect(tex).not.toContain("undefined");
    }
    expect(circuitQuantikz(getTemplate("bell-state")!.document)).toContain(String.raw`\targ{}`);
  });
});
