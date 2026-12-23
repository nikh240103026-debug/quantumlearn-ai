/**
 * Algorithm and protocol library for the Quantum Lab. Every template
 * is a complete CircuitDocument and is verified in
 * tests/quantum-templates.test.ts.
 */

import type {
  CircuitDocument,
  CircuitGate,
  CustomGateDefinition,
  GateParam,
  NoiseModel,
} from "./types";
import { builtinBlock, conditionBits, createDocument } from "./circuit";
import type { PrimitiveGate } from "./gates";

export type TemplateCategory =
  | "Foundations"
  | "Entanglement & protocols"
  | "Oracle algorithms"
  | "Fourier & phase estimation"
  | "Variational"
  | "Error correction"
  | "Noise";

export type TemplateLevel = "Beginner" | "Intermediate" | "Advanced";

export type QuantumTemplate = {
  id: string;
  name: string;
  category: TemplateCategory;
  level: TemplateLevel;
  description: string;
  /** What to look at after running it. */
  observe: string;
  concepts: string[];
  qubits: number;
  /** v1-compatible flat list (same as document.ops). */
  circuit: CircuitGate[];
  document: CircuitDocument;
};

/* ------------------------------------------------------------------ */
/* Builder with ASAP column layout                                     */
/* ------------------------------------------------------------------ */

type AddOptions = {
  controls?: number[];
  target2?: number;
  params?: GateParam[];
  condition?: { qubit: number; value: 0 | 1 };
};

class Builder {
  ops: CircuitGate[] = [];
  blocks: CustomGateDefinition[] = [];
  private frontier: number[];
  private counter = 0;

  constructor(private qubits: number) {
    this.frontier = new Array(qubits).fill(0);
  }

  private place(op: Omit<CircuitGate, "id" | "column">, span: number[]): this {
    const lo = Math.min(...span);
    const hi = Math.max(...span);
    let column = 0;
    for (let q = lo; q <= hi; q++) column = Math.max(column, this.frontier[q]);
    for (let q = lo; q <= hi; q++) this.frontier[q] = column + 1;
    this.ops.push({ ...op, id: `t${this.counter++}`, column });
    return this;
  }

  add(gate: PrimitiveGate, qubit: number, options: AddOptions = {}): this {
    const op: Omit<CircuitGate, "id" | "column"> = { gate, qubit };
    if (options.controls?.length) op.controls = options.controls;
    if (options.target2 !== undefined) op.target2 = options.target2;
    if (options.params) op.params = options.params;
    if (options.condition) op.condition = options.condition;

    return this.place(op, [
      qubit,
      ...(options.controls ?? []),
      ...(options.target2 !== undefined ? [options.target2] : []),
      ...(options.condition ? conditionBits(options.condition) : []),
    ]);
  }

  each(gate: PrimitiveGate, qubits: number[], options: AddOptions = {}): this {
    qubits.forEach((q) => this.add(gate, q, options));
    return this;
  }

  cx(control: number, target: number): this {
    return this.add("X", target, { controls: [control] });
  }

  block(definition: CustomGateDefinition, qubit: number, options: { inverse?: boolean; controls?: number[] } = {}): this {
    if (!this.blocks.some((block) => block.id === definition.id)) this.blocks.push(definition);
    const op: Omit<CircuitGate, "id" | "column"> = { gate: "BLOCK", qubit, blockId: definition.id };
    if (options.inverse) op.inverse = true;
    if (options.controls?.length) op.controls = options.controls;
    return this.place(op, [
      ...Array.from({ length: definition.size }, (_, i) => qubit + i),
      ...(options.controls ?? []),
    ]);
  }

  /** Start the next ops in a fresh column on every wire (visual grouping). */
  align(): this {
    const max = Math.max(...this.frontier);
    this.frontier.fill(max);
    return this;
  }

  measureAll(qubits = Array.from({ length: this.qubits }, (_, i) => i)): this {
    this.align();
    return this.each("M", qubits);
  }
}

type TemplateSpec = Omit<QuantumTemplate, "circuit" | "document" | "qubits"> & {
  qubits: number;
  build: (b: Builder) => void;
  params?: Record<string, number>;
  observable?: string;
  noise?: NoiseModel;
};

function template(spec: TemplateSpec): QuantumTemplate {
  const builder = new Builder(spec.qubits);
  spec.build(builder);

  const document = createDocument(spec.qubits, builder.ops, {
    name: spec.name,
    blocks: builder.blocks,
    params: spec.params ?? {},
    observable: spec.observable,
    noise: spec.noise ?? null,
  });

  const { build: _build, params: _params, observable: _observable, noise: _noise, ...meta } = spec;

  return { ...meta, circuit: document.ops, document };
}

/* ------------------------------------------------------------------ */
/* Custom blocks used by templates                                     */
/* ------------------------------------------------------------------ */

/** U|y⟩ = |7y mod 15⟩ on 4 qubits, y read MSB-first (top qubit = 8s bit). */
const MULT7_MOD15: CustomGateDefinition = (() => {
  const b = new Builder(4);
  // ×7 ≡ −(×8): the swaps rotate the bits right by one place (×8), then
  // X on all negates (15 − y). The reverse swap order would give ×13.
  b.add("SWAP", 3, { target2: 2 });
  b.add("SWAP", 2, { target2: 1 });
  b.add("SWAP", 1, { target2: 0 });
  b.each("X", [0, 1, 2, 3]);
  return {
    id: "mult7-mod15",
    name: "×7 mod 15",
    size: 4,
    ops: b.ops,
    description: "Modular multiplication |y⟩ → |7y mod 15⟩ (valid on y ∈ {1, …, 14}).",
  };
})();

/** H2 molecule (STO-3G, 0.735 Å) reduced to two qubits. Ground energy ≈ −1.857275 Ha. */
export const H2_HAMILTONIAN =
  "-1.052373245772859 + 0.39793742484318045 Z0 - 0.39793742484318045 Z1 - 0.01128010425623538 Z0 Z1 + 0.18093119978423156 X0 X1";

export const H2_GROUND_ENERGY = -1.857275030202382;

/* ------------------------------------------------------------------ */
/* Library                                                             */
/* ------------------------------------------------------------------ */

export const QUANTUM_TEMPLATES: QuantumTemplate[] = [
  template({
    id: "superposition",
    name: "Superposition",
    category: "Foundations",
    level: "Beginner",
    description: "A Hadamard puts one qubit into an equal superposition of |0⟩ and |1⟩.",
    observe: "Probabilities are 50/50 and the Bloch vector points along +X.",
    concepts: ["superposition", "Hadamard", "Born rule"],
    qubits: 1,
    build: (b) => b.add("H", 0),
  }),

  template({
    id: "bloch-rotations",
    name: "Bloch sphere rotations",
    category: "Foundations",
    level: "Beginner",
    description: "RY(θ) then RZ(φ) reaches any point on the Bloch sphere. Move the θ and φ sliders in the Parameters panel.",
    observe: "P(1) = sin²(θ/2); φ only changes the relative phase, not the probabilities.",
    concepts: ["Bloch sphere", "rotation gates", "relative phase"],
    qubits: 1,
    params: { theta: Math.PI / 3, phi: Math.PI / 4 },
    observable: "Z0",
    build: (b) => b.add("RY", 0, { params: ["theta"] }).add("RZ", 0, { params: ["phi"] }),
  }),

  template({
    id: "phase-kickback",
    name: "Phase kickback",
    category: "Foundations",
    level: "Intermediate",
    description: "With the target in |−⟩, a CNOT kicks a −1 phase back onto the control, the mechanism behind every oracle algorithm.",
    observe: "q0 ends in |1⟩ with certainty even though the CNOT 'acts' on q1.",
    concepts: ["phase kickback", "eigenstates", "oracles"],
    qubits: 2,
    build: (b) => b.add("X", 1).align().each("H", [0, 1]).cx(0, 1).add("H", 0).measureAll([0]),
  }),

  template({
    id: "bell-state",
    name: "Bell state |Φ+⟩",
    category: "Entanglement & protocols",
    level: "Beginner",
    description: "H followed by CNOT creates the maximally entangled state (|00⟩ + |11⟩)/√2.",
    observe: "Only 00 and 11 appear. Each qubit's Bloch vector shrinks to the centre: entropy 1 bit.",
    concepts: ["entanglement", "CNOT", "Bell basis"],
    qubits: 2,
    observable: "Z0 Z1",
    build: (b) => b.add("H", 0).cx(0, 1),
  }),

  template({
    id: "ghz-state",
    name: "GHZ state",
    category: "Entanglement & protocols",
    level: "Beginner",
    description: "Three-qubit Greenberger–Horne–Zeilinger state (|000⟩ + |111⟩)/√2.",
    observe: "All three qubits always agree. ⟨X0 X1 X2⟩ = +1.",
    concepts: ["multipartite entanglement", "GHZ"],
    qubits: 3,
    observable: "X0 X1 X2",
    build: (b) => b.add("H", 0).cx(0, 1).cx(1, 2),
  }),

  template({
    id: "superdense-coding",
    name: "Superdense coding",
    category: "Entanglement & protocols",
    level: "Intermediate",
    description: "Alice sends two classical bits (here 11) by acting on her half of a Bell pair with Z and X; Bob decodes with CNOT and H.",
    observe: "Bob reads 11 with probability 1. Remove the X or Z to send 01, 10 or 00.",
    concepts: ["superdense coding", "Bell measurement"],
    qubits: 2,
    build: (b) => b.add("H", 0).cx(0, 1).align().add("Z", 0).add("X", 0).align().cx(0, 1).add("H", 0).measureAll(),
  }),

  template({
    id: "teleportation",
    name: "Quantum teleportation",
    category: "Entanglement & protocols",
    level: "Intermediate",
    description: "q0's unknown state RY(θ)|0⟩ is moved to q2 using a Bell pair, two mid-circuit measurements and classically controlled X and Z corrections.",
    observe: "q2's Bloch vector matches the input state for every measurement outcome. Change θ and check again.",
    concepts: ["teleportation", "mid-circuit measurement", "feed-forward"],
    qubits: 3,
    params: { theta: 1.2 },
    observable: "Z2",
    build: (b) =>
      b
        .add("RY", 0, { params: ["theta"] })
        .align()
        .add("H", 1)
        .cx(1, 2)
        .align()
        .cx(0, 1)
        .add("H", 0)
        .align()
        .each("M", [0, 1])
        .add("X", 2, { condition: { qubit: 1, value: 1 } })
        .add("Z", 2, { condition: { qubit: 0, value: 1 } }),
  }),

  template({
    id: "entanglement-swapping",
    name: "Entanglement swapping",
    category: "Entanglement & protocols",
    level: "Advanced",
    description: "Two Bell pairs (q0–q1, q2–q3). A Bell measurement on q1, q2 plus corrections leaves q0 and q3 entangled although they never interacted.",
    observe: "⟨Z0 Z3⟩ = ⟨X0 X3⟩ = +1: q0 and q3 share |Φ+⟩.",
    concepts: ["entanglement swapping", "quantum repeaters"],
    qubits: 4,
    observable: "Z0 Z3 + X0 X3",
    build: (b) =>
      b
        .each("H", [0, 2])
        .cx(0, 1)
        .cx(2, 3)
        .align()
        .cx(1, 2)
        .add("H", 1)
        .align()
        .each("M", [1, 2])
        .add("X", 3, { condition: { qubit: 2, value: 1 } })
        .add("Z", 3, { condition: { qubit: 1, value: 1 } }),
  }),

  template({
    id: "swap-test",
    name: "Swap test",
    category: "Entanglement & protocols",
    level: "Intermediate",
    description: "Estimates the overlap of two states: P(ancilla = 0) = (1 + |⟨ψ|φ⟩|²)/2. Here ψ = RY(a)|0⟩ and φ = RY(b)|0⟩.",
    observe: "With a = b the ancilla always reads 0; at |a − b| = π it is 50/50.",
    concepts: ["swap test", "Fredkin gate", "state overlap"],
    qubits: 3,
    params: { a: 0.6, b: 1.9 },
    observable: "Z0",
    build: (b) =>
      b
        .add("RY", 1, { params: ["a"] })
        .add("RY", 2, { params: ["b"] })
        .align()
        .add("H", 0)
        .add("SWAP", 1, { target2: 2, controls: [0] })
        .add("H", 0)
        .measureAll([0]),
  }),

  template({
    id: "deutsch-jozsa",
    name: "Deutsch–Jozsa",
    category: "Oracle algorithms",
    level: "Intermediate",
    description: "Decides with one query whether f: {0,1}³ → {0,1} is constant or balanced. The oracle here is balanced: f(x) = x0 ⊕ x1 ⊕ x2.",
    observe: "The input register never reads 000, so f is balanced. Delete the oracle's CNOTs to get a constant f and see 000.",
    concepts: ["quantum parallelism", "phase kickback", "query complexity"],
    qubits: 4,
    build: (b) =>
      b
        .add("X", 3)
        .align()
        .each("H", [0, 1, 2, 3])
        .align()
        .cx(0, 3)
        .cx(1, 3)
        .cx(2, 3)
        .align()
        .each("H", [0, 1, 2])
        .measureAll([0, 1, 2]),
  }),

  template({
    id: "bernstein-vazirani",
    name: "Bernstein–Vazirani",
    category: "Oracle algorithms",
    level: "Intermediate",
    description: "Finds a hidden bitstring s from one query of f(x) = s·x mod 2. Hidden string: s = 1011.",
    observe: "The input register reads 1011 with certainty.",
    concepts: ["hidden string", "phase oracle"],
    qubits: 5,
    build: (b) =>
      b
        .add("X", 4)
        .align()
        .each("H", [0, 1, 2, 3, 4])
        .align()
        .cx(0, 4)
        .cx(2, 4)
        .cx(3, 4)
        .align()
        .each("H", [0, 1, 2, 3])
        .measureAll([0, 1, 2, 3]),
  }),

  template({
    id: "simon",
    name: "Simon's algorithm",
    category: "Oracle algorithms",
    level: "Advanced",
    description: "f(x) = f(x ⊕ s) with hidden period s = 11. Each run returns y with y·s = 0 mod 2; a few runs reveal s classically.",
    observe: "The first register only reads 00 or 11 — both satisfy y·11 = 0, so s = 11.",
    concepts: ["hidden subgroup", "exponential speed-up", "classical post-processing"],
    qubits: 4,
    build: (b) =>
      b
        .each("H", [0, 1])
        .align()
        .cx(0, 2)
        .cx(0, 3)
        .cx(1, 2)
        .cx(1, 3)
        .align()
        .each("H", [0, 1])
        .measureAll([0, 1]),
  }),

  template({
    id: "grover-2",
    name: "Grover search (2 qubits)",
    category: "Oracle algorithms",
    level: "Intermediate",
    description: "One Grover iteration finds the marked item |11⟩ among four with certainty: CZ oracle, then the diffuser.",
    observe: "P(11) = 1 after a single iteration.",
    concepts: ["amplitude amplification", "oracle", "diffusion operator"],
    qubits: 2,
    build: (b) => {
      b.each("H", [0, 1]).align();
      b.add("Z", 1, { controls: [0] }).align();
      b.block(builtinBlock("grover-diffuser", 2), 0);
      b.measureAll();
    },
  }),

  template({
    id: "grover-3",
    name: "Grover search (3 qubits)",
    category: "Oracle algorithms",
    level: "Advanced",
    description: "Searches 8 items for |101⟩ with two iterations of the phase-oracle and diffuser blocks (optimal: ⌊π/4·√8⌋ = 2).",
    observe: "P(101) ≈ 0.945. Add a third iteration and watch the probability fall: Grover overshoots.",
    concepts: ["amplitude amplification", "optimal iterations", "multi-controlled Z"],
    qubits: 3,
    build: (b) => {
      const oracle = builtinBlock("phase-oracle", 3, ["101"]);
      const diffuser = builtinBlock("grover-diffuser", 3);
      b.each("H", [0, 1, 2]).align();
      for (let k = 0; k < 2; k++) {
        b.block(oracle, 0).block(diffuser, 0);
      }
      b.measureAll();
    },
  }),

  template({
    id: "qft-3",
    name: "Quantum Fourier transform",
    category: "Fourier & phase estimation",
    level: "Intermediate",
    description: "QFT on 3 qubits applied to |101⟩ (= 5). Open the block to see H, controlled-phase and SWAP gates.",
    observe: "All 8 outcomes are equally likely, but the amplitudes carry phases e^{2πi·5k/8}. Check the State tab's phase colours.",
    concepts: ["QFT", "controlled phase", "phase encoding"],
    qubits: 3,
    build: (b) => {
      b.add("X", 0).add("X", 2).align();
      b.block(builtinBlock("qft", 3), 0);
    },
  }),

  template({
    id: "qft-roundtrip",
    name: "QFT then inverse QFT",
    category: "Fourier & phase estimation",
    level: "Beginner",
    description: "QFT followed by QFT† returns any input unchanged, which shows the block inverse in action.",
    observe: "The output equals the input |110⟩. The Unitary tab shows the identity.",
    concepts: ["unitarity", "inverse circuits"],
    qubits: 3,
    build: (b) => {
      const qft = builtinBlock("qft", 3);
      b.add("X", 0).add("X", 1).align();
      b.block(qft, 0).block(qft, 0, { inverse: true });
    },
  }),

  template({
    id: "phase-estimation",
    name: "Quantum phase estimation",
    category: "Fourier & phase estimation",
    level: "Advanced",
    description: "Estimates the eigenphase of T on |1⟩: T|1⟩ = e^{2πi·(1/8)}|1⟩. Three counting qubits apply controlled-T^(2^k), then QFT†.",
    observe: "The counting register reads 001 = 1, so φ = 1/8. Change the controlled-P angles to estimate other phases.",
    concepts: ["phase estimation", "controlled powers", "inverse QFT"],
    qubits: 4,
    build: (b) => {
      b.add("X", 3).each("H", [0, 1, 2]).align();
      // qubit j controls U^(2^(2−j)), U = P(π/4)
      b.add("P", 3, { controls: [0], params: ["pi"] });
      b.add("P", 3, { controls: [1], params: ["pi/2"] });
      b.add("P", 3, { controls: [2], params: ["pi/4"] });
      b.align();
      b.block(builtinBlock("qft", 3), 0, { inverse: true });
      b.measureAll([0, 1, 2]);
    },
  }),

  template({
    id: "shor-15",
    name: "Shor's algorithm (N = 15)",
    category: "Fourier & phase estimation",
    level: "Advanced",
    description: "Order finding for a = 7 mod 15 with 4 counting qubits and a 4-qubit work register in |1⟩, using a custom ×7 mod 15 block. The order r gives the factors gcd(7^(r/2) ± 1, 15).",
    observe: "Counting register: 0000, 0100, 1000, 1100 (0, 4, 8, 12 → phases 0, 1/4, 1/2, 3/4) ⇒ r = 4 ⇒ gcd(49 ± 1, 15) = 3 and 5.",
    concepts: ["order finding", "modular exponentiation", "continued fractions"],
    qubits: 8,
    build: (b) => {
      b.add("X", 7).each("H", [0, 1, 2, 3]).align();
      for (let j = 0; j < 4; j++) {
        const power = 2 ** (3 - j);
        for (let k = 0; k < power; k++) b.block(MULT7_MOD15, 4, { controls: [j] });
      }
      b.align();
      b.block(builtinBlock("qft", 4), 0, { inverse: true });
      b.measureAll([0, 1, 2, 3]);
    },
  }),

  template({
    id: "vqe-h2",
    name: "VQE: H₂ ground state",
    category: "Variational",
    level: "Advanced",
    description: "A hardware-efficient ansatz for the 2-qubit H₂ Hamiltonian (STO-3G, 0.735 Å). Open the Optimize tab and minimise ⟨H⟩.",
    observe: "The optimiser reaches ≈ −1.8573 Ha, the exact ground energy (chemical accuracy is 1.6 mHa).",
    concepts: ["VQE", "ansatz", "expectation values", "classical optimiser"],
    qubits: 2,
    params: { t0: 0, t1: 0, t2: 0, t3: 0 },
    observable: H2_HAMILTONIAN,
    build: (b) =>
      b
        .add("RY", 0, { params: ["t0"] })
        .add("RY", 1, { params: ["t1"] })
        .cx(0, 1)
        .add("RY", 0, { params: ["t2"] })
        .add("RY", 1, { params: ["t3"] }),
  }),

  template({
    id: "qaoa-maxcut",
    name: "QAOA: MaxCut on a triangle",
    category: "Variational",
    level: "Advanced",
    description: "Depth-1 QAOA for MaxCut on a 3-node triangle: RZZ cost layer with angle γ, RX mixer with angle 2β. Minimise ⟨Σ ZiZj⟩/2 in the Optimize tab.",
    observe: "At the optimum the 6 two-edge cuts (001, 010, …) dominate and ⟨cost⟩ approaches −0.5.",
    concepts: ["QAOA", "combinatorial optimisation", "cost Hamiltonian"],
    qubits: 3,
    params: { gamma: 0.8, beta: 0.4 },
    observable: "0.5 Z0 Z1 + 0.5 Z1 Z2 + 0.5 Z0 Z2",
    build: (b) =>
      b
        .each("H", [0, 1, 2])
        .align()
        .add("RZZ", 0, { target2: 1, params: ["gamma"] })
        .add("RZZ", 1, { target2: 2, params: ["gamma"] })
        .add("RZZ", 0, { target2: 2, params: ["gamma"] })
        .align()
        .each("RX", [0, 1, 2], { params: ["2*beta"] }),
  }),

  template({
    id: "bit-flip-code",
    name: "3-qubit bit-flip code",
    category: "Error correction",
    level: "Intermediate",
    description: "Encodes RY(θ)|0⟩ into three qubits, injects an X error on q1, extracts the syndrome into two ancillas and corrects it coherently with Toffoli gates.",
    observe: "q0 ends in the original state (compare its Bloch vector with RY(θ)|0⟩) and the syndrome ancillas read 11 = 'error on q1'. Move the X error to q0 or q2.",
    concepts: ["repetition code", "syndrome", "stabilisers"],
    qubits: 5,
    params: { theta: 1.0 },
    observable: "Z0",
    build: (b) => {
      b.add("RY", 0, { params: ["theta"] }).align();
      b.cx(0, 1).cx(0, 2).align();
      b.add("X", 1).align(); // error
      b.cx(0, 3).cx(1, 3).cx(1, 4).cx(2, 4).align();
      // syndrome a0 a1: 10 → q0, 11 → q1, 01 → q2
      b.add("X", 1, { controls: [3, 4] });
      b.add("X", 4).add("X", 0, { controls: [3, 4] }).add("X", 4);
      b.add("X", 3).add("X", 2, { controls: [3, 4] }).add("X", 3);
      b.align();
      b.cx(0, 2).cx(0, 1);
    },
  }),

  template({
    id: "phase-flip-code",
    name: "3-qubit phase-flip code",
    category: "Error correction",
    level: "Intermediate",
    description: "The bit-flip code in the Hadamard basis protects against a Z error (here on q2). Decoding uses majority vote with a Toffoli.",
    observe: "q0 returns to RY(θ)|0⟩ despite the phase flip.",
    concepts: ["phase errors", "basis change", "majority vote"],
    qubits: 3,
    params: { theta: 0.7 },
    observable: "Z0",
    build: (b) => {
      b.add("RY", 0, { params: ["theta"] }).align();
      b.cx(0, 1).cx(0, 2).align().each("H", [0, 1, 2]).align();
      b.add("Z", 2).align(); // error
      b.each("H", [0, 1, 2]).align().cx(0, 1).cx(0, 2).add("X", 0, { controls: [1, 2] });
    },
  }),

  template({
    id: "shor-9",
    name: "Shor 9-qubit code",
    category: "Error correction",
    level: "Advanced",
    description: "The first code to correct an arbitrary single-qubit error. Here a Y error hits q4; decoding by majority votes restores q0.",
    observe: "q0 returns to RY(θ)|0⟩. Replace the Y with X, Z or any rotation on any single qubit — it is still corrected.",
    concepts: ["concatenated codes", "arbitrary errors", "discretisation of errors"],
    qubits: 9,
    params: { theta: 2.1 },
    observable: "Z0",
    build: (b) => {
      b.add("RY", 0, { params: ["theta"] }).align();
      b.cx(0, 3).cx(0, 6).align().each("H", [0, 3, 6]).align();
      for (const q of [0, 3, 6]) b.cx(q, q + 1).cx(q, q + 2);
      b.align().add("Y", 4).align(); // error
      for (const q of [0, 3, 6]) b.cx(q, q + 1).cx(q, q + 2).add("X", q, { controls: [q + 1, q + 2] });
      b.align().each("H", [0, 3, 6]).align();
      b.cx(0, 3).cx(0, 6).add("X", 0, { controls: [3, 6] });
    },
  }),

  template({
    id: "ramsey-dephasing",
    name: "Ramsey experiment under dephasing",
    category: "Noise",
    level: "Intermediate",
    description: "H, ten idle steps, H. Without noise the qubit returns to |0⟩; phase damping on each idle step destroys the coherence (T2 decay).",
    observe: "With the noise model on, P(1) grows towards 0.5. Turn noise off in the toolbar to compare.",
    concepts: ["decoherence", "T2", "phase damping"],
    qubits: 1,
    noise: { depolarizing1q: 0, depolarizing2q: 0, amplitudeDamping: 0, phaseDamping: 0.05, readout: 0 },
    build: (b) => {
      b.add("H", 0);
      for (let k = 0; k < 10; k++) b.add("I", 0);
      b.add("H", 0);
    },
  }),

  template({
    id: "noisy-ghz",
    name: "GHZ on noisy hardware",
    category: "Noise",
    level: "Advanced",
    description: "A 5-qubit GHZ state with realistic gate and readout errors (≈ superconducting device).",
    observe: "Unwanted bitstrings appear and the Hellinger fidelity with the ideal distribution drops below 1. Compare the QuantumLearn Simulator with Qiskit Aer.",
    concepts: ["NISQ", "depolarizing noise", "readout error", "fidelity"],
    qubits: 5,
    noise: { depolarizing1q: 0.002, depolarizing2q: 0.02, amplitudeDamping: 0.005, phaseDamping: 0.005, readout: 0.02 },
    observable: "Z0 Z4",
    build: (b) => b.add("H", 0).cx(0, 1).cx(1, 2).cx(2, 3).cx(3, 4),
  }),
];

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  "Foundations",
  "Entanglement & protocols",
  "Oracle algorithms",
  "Fourier & phase estimation",
  "Variational",
  "Error correction",
  "Noise",
];

export function getTemplate(id: string): QuantumTemplate | undefined {
  return QUANTUM_TEMPLATES.find((item) => item.id === id);
}
