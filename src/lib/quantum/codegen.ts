/**
 * Source-code generators for Qiskit, Cirq and PennyLane.
 *
 * All generators work on the flattened circuit (blocks expanded,
 * parameters resolved), so the code always runs exactly what the lab
 * simulated.
 */

import type { CircuitGate, CustomGateDefinition, PrimitiveOp } from "./types";
import { conditionBits, flattenCircuit } from "./circuit";
import { formatAngle } from "./expr";

export type CodegenContext = {
  blocks?: CustomGateDefinition[];
  params?: Record<string, number>;
};

function flatten(circuit: CircuitGate[], context: CodegenContext): PrimitiveOp[] {
  try {
    return flattenCircuit(circuit, context.blocks ?? [], context.params ?? {});
  } catch {
    return [];
  }
}

/** Angle as Python source: "pi/4", "-3*pi/2", "0.731". */
export function pyAngle(value: number): string {
  const text = formatAngle(value);
  if (!text.includes("π")) return text === "0" ? "0" : String(Number(value.toPrecision(12)));
  return text
    .replace(/^(-?)π/, "$1pi")
    .replace(/^(-?)(\d+)π/, "$1$2*pi");
}

const hasMeasurement = (ops: PrimitiveOp[]) => ops.some((op) => op.gate === "M");
const isDynamic = (ops: PrimitiveOp[]) => ops.some((op) => op.gate === "M" || op.gate === "RESET" || op.condition);

/** Python numpy literal for a matrix, e.g. np.array([[1, 0], [0, 1j]]). */
function pyMatrix(entries: Array<[number, number]>): string {
  const n = Math.round(Math.sqrt(entries.length));
  const num = (v: number) => String(Number(v.toPrecision(12)));
  const cell = ([re, im]: [number, number]) =>
    Math.abs(im) < 1e-12 ? num(re) : Math.abs(re) < 1e-12 ? `${num(im)}j` : `${num(re)}${im < 0 ? "-" : "+"}${num(Math.abs(im))}j`;
  const rows = Array.from({ length: n }, (_, r) => `[${entries.slice(r * n, r * n + n).map(cell).join(", ")}]`);
  return `np.array([${rows.join(", ")}])`;
}

/** Bits of a condition with the value each must have (first = most significant). */
function conditionTerms(op: PrimitiveOp): Array<[number, 0 | 1]> {
  if (!op.condition) return [];
  const bits = conditionBits(op.condition);
  return bits.map((q, i) => [q, ((op.condition!.value >> (bits.length - 1 - i)) & 1) as 0 | 1]);
}

/* ------------------------------------------------------------------ */
/* Qiskit                                                              */
/* ------------------------------------------------------------------ */

const QISKIT_CLASS: Record<string, string> = {
  I: "IGate", X: "XGate", Y: "YGate", Z: "ZGate", H: "HGate", S: "SGate", SDG: "SdgGate",
  T: "TGate", TDG: "TdgGate", SX: "SXGate", SXDG: "SXdgGate", RX: "RXGate", RY: "RYGate",
  RZ: "RZGate", P: "PhaseGate", U: "UGate", SWAP: "SwapGate", RXX: "RXXGate", RYY: "RYYGate", RZZ: "RZZGate",
  ISWAP: "iSwapGate", ECR: "ECRGate",
};

/** One Qiskit statement for a flattened operation; adds what it needs to `imports`. */
export function qiskitLine(op: PrimitiveOp, imports: Set<string>): string {
  const p = (op.params ?? []).map(pyAngle);
  const t = op.target2 !== undefined ? [op.qubit, op.target2] : [op.qubit];
  const c = op.controls ?? [];
  const name = op.gate.toLowerCase();

  if (op.gate === "GPHASE") return `qc.global_phase += ${p[0]}`;
  if (op.gate === "MATRIX" || op.gate === "MATRIX2") {
    imports.add("UnitaryGate");
    imports.add("numpy");
    // Qiskit's first qarg is the LEAST significant bit, so pass targets reversed.
    const qargs = [...c, ...[...t].reverse()];
    const gate = `UnitaryGate(${pyMatrix(op.matrix ?? [])})`;
    return `qc.append(${c.length ? `${gate}.control(${c.length})` : gate}, [${qargs.join(", ")}])`;
  }
  if (op.gate === "M") return `qc.measure(${op.qubit}, ${op.qubit})`;
  if (op.gate === "RESET") return `qc.reset(${op.qubit})`;
  if (op.gate === "BARRIER") return "qc.barrier()";

  const args = (qs: number[]) => qs.join(", ");

  if (c.length === 0) {
    const method = op.gate === "I" ? "id" : name;
    return `qc.${method}(${[...p, ...t].join(", ")})`;
  }

  // Native shortcuts.
  if (c.length === 1) {
    const shortcut: Record<string, string> = { X: "cx", Y: "cy", Z: "cz", H: "ch", P: "cp", RX: "crx", RY: "cry", RZ: "crz", SWAP: "cswap", SX: "csx" };
    if (shortcut[op.gate]) return `qc.${shortcut[op.gate]}(${[...p, c[0], ...t].join(", ")})`;
    if (op.gate === "U") return `qc.cu(${p.join(", ")}, 0, ${c[0]}, ${t[0]})`;
  }
  if (op.gate === "X" && c.length === 2) return `qc.ccx(${args([...c, ...t])})`;
  if (op.gate === "Z" && c.length === 2) return `qc.ccz(${args([...c, ...t])})`;
  if (op.gate === "X") return `qc.mcx([${args(c)}], ${t[0]})`;
  if (op.gate === "P") return `qc.mcp(${p[0]}, [${args(c)}], ${t[0]})`;

  const cls = QISKIT_CLASS[op.gate];
  imports.add(cls);
  return `qc.append(${cls}(${p.join(", ")}).control(${c.length}), [${args([...c, ...t])}])`;
}

export function generateQiskitCode(
  qubits: number,
  circuit: CircuitGate[],
  context: CodegenContext = {},
): string {
  const ops = flatten(circuit, context);
  const imports = new Set<string>();
  const body: string[] = [];

  let usesExpr = false;

  for (const op of ops) {
    const line = qiskitLine(op, imports);
    const terms = conditionTerms(op);
    if (terms.length === 1) {
      body.push(`with qc.if_test((qc.clbits[${terms[0][0]}], ${terms[0][1]})):`);
      body.push(`    ${line}`);
    } else if (terms.length > 1) {
      usesExpr = true;
      const parts = terms.map(([q, v]) => (v ? `qc.clbits[${q}]` : `expr.logic_not(qc.clbits[${q}])`));
      const test = parts.reduce((acc, part) => `expr.logic_and(${acc}, ${part})`);
      body.push(`with qc.if_test(${test}):`);
      body.push(`    ${line}`);
    } else {
      body.push(line);
    }
  }

  const usesNumpy = imports.delete("numpy");
  const usesPi = body.some((line) => line.includes("pi"));
  const lines = [
    "from qiskit import QuantumCircuit",
    ...(imports.size ? [`from qiskit.circuit.library import ${[...imports].sort().join(", ")}`] : []),
    ...(usesExpr ? ["from qiskit.circuit.classical import expr"] : []),
    ...(usesNumpy ? ["import numpy as np"] : []),
    ...(usesPi ? ["from numpy import pi"] : []),
    "",
    "# Note: Qiskit prints bitstrings with qubit 0 on the RIGHT;",
    "# QuantumLearn shows qubit 0 on the LEFT.",
    `qc = QuantumCircuit(${qubits}, ${qubits})`,
    "",
    ...body,
    "",
    "print(qc.draw())",
  ];

  if (!isDynamic(ops)) {
    lines.push(
      "",
      "from qiskit.quantum_info import Statevector",
      "print(Statevector.from_instruction(qc).probabilities_dict())",
    );
  } else {
    lines.push(
      "",
      "from qiskit_aer import AerSimulator",
      ...(hasMeasurement(ops) ? [] : ["qc.measure_all(add_bits=False)"]),
      "print(AerSimulator().run(qc, shots=1024).result().get_counts())",
    );
  }

  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* Cirq                                                                */
/* ------------------------------------------------------------------ */

function cirqGate(op: PrimitiveOp): string {
  const [a = 0, b = 0, c = 0] = op.params ?? [];

  switch (op.gate) {
    case "I": return "cirq.I";
    case "X": return "cirq.X";
    case "Y": return "cirq.Y";
    case "Z": return "cirq.Z";
    case "H": return "cirq.H";
    case "S": return "cirq.S";
    case "SDG": return "cirq.S**-1";
    case "T": return "cirq.T";
    case "TDG": return "cirq.T**-1";
    case "SX": return "cirq.X**0.5";
    case "SXDG": return "cirq.X**-0.5";
    case "RX": return `cirq.rx(${pyAngle(a)})`;
    case "RY": return `cirq.ry(${pyAngle(a)})`;
    case "RZ": return `cirq.rz(${pyAngle(a)})`;
    case "P": return `cirq.ZPowGate(exponent=${pyAngle(a)} / pi)`;
    case "U": return `u_gate(${pyAngle(a)}, ${pyAngle(b)}, ${pyAngle(c)})`;
    case "SWAP": return "cirq.SWAP";
    case "RXX": return `cirq.XXPowGate(exponent=${pyAngle(a)} / pi, global_shift=-0.5)`;
    case "RYY": return `cirq.YYPowGate(exponent=${pyAngle(a)} / pi, global_shift=-0.5)`;
    case "RZZ": return `cirq.ZZPowGate(exponent=${pyAngle(a)} / pi, global_shift=-0.5)`;
    case "ISWAP": return "cirq.ISWAP";
    case "ECR":
      return "cirq.MatrixGate(np.array([[0, 0, 1, 1j], [0, 0, 1j, 1], [1, -1j, 0, 0], [-1j, 1, 0, 0]]) / np.sqrt(2))";
    case "MATRIX":
    case "MATRIX2":
      return `cirq.MatrixGate(${pyMatrix(op.matrix ?? [])})`;
    default: return "cirq.I";
  }
}

export function generateCirqCode(
  qubits: number,
  circuit: CircuitGate[],
  context: CodegenContext = {},
): string {
  const ops = flatten(circuit, context);
  const body: string[] = [];
  let usesU = false;
  let usesSympy = false;

  for (const op of ops) {
    let line: string;

    if (op.gate === "BARRIER") continue;

    if (op.gate === "GPHASE") {
      line = `cirq.global_phase_operation(np.exp(1j * ${pyAngle(op.params?.[0] ?? 0)}))`;
    } else if (op.gate === "M") {
      line = `cirq.measure(q[${op.qubit}], key="c${op.qubit}")`;
    } else if (op.gate === "RESET") {
      line = `cirq.ResetChannel().on(q[${op.qubit}])`;
    } else {
      if (op.gate === "U") usesU = true;
      const gate = cirqGate(op);
      const targets = op.target2 !== undefined ? [op.qubit, op.target2] : [op.qubit];
      const controls = op.controls ?? [];
      const qs = [...controls, ...targets].map((i) => `q[${i}]`).join(", ");
      line = controls.length
        ? `(${gate}).controlled(num_controls=${controls.length}).on(${qs})`
        : `(${gate}).on(${qs})`;
    }

    const terms = conditionTerms(op);
    if (terms.length === 1 && terms[0][1] === 1) {
      line = `${line}.with_classical_controls("c${terms[0][0]}")`;
    } else if (terms.length) {
      usesSympy = true;
      const eqs = terms.map(([q, v]) => `sympy.Eq(sympy.Symbol("c${q}"), ${v})`);
      line = `${line}.with_classical_controls(cirq.SympyCondition(${eqs.length === 1 ? eqs[0] : `sympy.And(${eqs.join(", ")})`}))`;
    }

    body.push(`circuit.append(${line})`);
  }

  const lines = [
    "import cirq",
    "import numpy as np",
    "from numpy import pi",
    ...(usesSympy ? ["import sympy"] : []),
    "",
  ];

  if (usesU) {
    lines.push(
      "def u_gate(theta, phi, lam):",
      "    # Qiskit/OpenQASM U(θ, φ, λ)",
      "    return cirq.MatrixGate(np.array([",
      "        [np.cos(theta / 2), -np.exp(1j * lam) * np.sin(theta / 2)],",
      "        [np.exp(1j * phi) * np.sin(theta / 2), np.exp(1j * (phi + lam)) * np.cos(theta / 2)],",
      "    ]))",
      "",
    );
  }

  lines.push(
    `q = cirq.LineQubit.range(${qubits})`,
    "circuit = cirq.Circuit()",
    "",
    ...body,
    "",
    "print(circuit)",
  );

  if (isDynamic(ops)) {
    lines.push("", "result = cirq.Simulator().run(circuit, repetitions=1024)", "print(result)");
  } else {
    lines.push("", "state = cirq.Simulator().simulate(circuit, qubit_order=q).final_state_vector", "print(np.round(np.abs(state) ** 2, 4))");
  }

  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* PennyLane                                                           */
/* ------------------------------------------------------------------ */

function pennylaneOp(op: PrimitiveOp): { fn: string; args: string; wires: string } {
  const p = (op.params ?? []).map(pyAngle);
  const wires = op.target2 !== undefined ? `[${op.qubit}, ${op.target2}]` : `${op.qubit}`;
  const table: Record<string, string> = {
    I: "qml.Identity", X: "qml.PauliX", Y: "qml.PauliY", Z: "qml.PauliZ", H: "qml.Hadamard",
    S: "qml.S", T: "qml.T", SX: "qml.SX", RX: "qml.RX", RY: "qml.RY", RZ: "qml.RZ",
    P: "qml.PhaseShift", U: "qml.U3", SWAP: "qml.SWAP", RXX: "qml.IsingXX", RYY: "qml.IsingYY", RZZ: "qml.IsingZZ",
  };

  if (op.gate === "SDG") return { fn: "qml.adjoint(qml.S)", args: "", wires };
  if (op.gate === "ISWAP") return { fn: "qml.ISWAP", args: "", wires };
  if (op.gate === "ECR") return { fn: "qml.ECR", args: "", wires };
  if (op.gate === "MATRIX" || op.gate === "MATRIX2") return { fn: "qml.QubitUnitary", args: pyMatrix(op.matrix ?? []), wires };
  if (op.gate === "TDG") return { fn: "qml.adjoint(qml.T)", args: "", wires };
  if (op.gate === "SXDG") return { fn: "qml.adjoint(qml.SX)", args: "", wires };

  return { fn: table[op.gate] ?? "qml.Identity", args: p.join(", "), wires };
}

export function generatePennyLaneCode(
  qubits: number,
  circuit: CircuitGate[],
  context: CodegenContext = {},
): string {
  const ops = flatten(circuit, context);
  const body: string[] = [];
  const lastMeasure = new Map<number, string>();
  let counter = 0;

  for (const op of ops) {
    if (op.gate === "BARRIER") continue;

    if (op.gate === "M") {
      const name = `m${counter++}`;
      lastMeasure.set(op.qubit, name);
      body.push(`${name} = qml.measure(${op.qubit})`);
      continue;
    }

    if (op.gate === "RESET") {
      body.push(`qml.measure(${op.qubit}, reset=True)`);
      continue;
    }

    if (op.gate === "GPHASE") {
      // PennyLane's GlobalPhase(φ) multiplies by e^{-iφ}.
      body.push(`qml.GlobalPhase(-(${pyAngle(op.params?.[0] ?? 0)}))`);
      continue;
    }

    const { fn, args, wires } = pennylaneOp(op);
    const call = `${fn}(${args ? `${args}, ` : ""}wires=${wires})`;
    let line = op.controls?.length
      ? `qml.ctrl(${call}, control=[${op.controls.join(", ")}])`
      : call;

    const terms = conditionTerms(op);
    if (terms.length) {
      const parts = terms.map(([q, v]) => {
        const m = lastMeasure.get(q);
        return m ? `(${m} == ${v})` : null;
      });
      const test = parts.some((part) => part === null)
        ? `False  # a condition bit is never measured`
        : parts.join(" & ");
      line = `qml.cond(${test}, lambda: ${line})()`;
    }

    body.push(line);
  }

  const dynamic = isDynamic(ops);

  return [
    "import pennylane as qml",
    "import numpy as np",
    "from numpy import pi",
    "",
    // Mid-circuit measurements need auxiliary wires, so don't fix the count.
    dynamic ? `dev = qml.device("default.qubit")` : `dev = qml.device("default.qubit", wires=${qubits})`,
    "",
    "@qml.qnode(dev)",
    "def circuit():",
    ...(body.length ? body.map((line) => `    ${line}`) : ["    pass"]),
    dynamic
      ? `    return qml.probs(wires=range(${qubits}))`
      : "    return qml.state()",
    "",
    "print(qml.draw(circuit)())",
    "print(circuit())",
  ].join("\n");
}
