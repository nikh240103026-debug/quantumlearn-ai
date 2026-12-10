/**
 * Guided lab exercises with automatic checking. Each challenge has a
 * goal, optional starting circuit, constraints, hints, a worked
 * solution and an explanation shown after it is solved.
 */

import type { CircuitDocument, CircuitGate, Complex, CustomGateDefinition, GateParam } from "./types";
import { builtinBlock, flattenCircuit, normalizeGate } from "./circuit";
import { simulate } from "./engine";
import {
  circuitUnitary,
  expectation,
  parseObservable,
  qubitReport,
  resultFidelity,
  unitaryFidelity,
} from "./analysis";
import type { PrimitiveGate } from "./gates";
import { H2_HAMILTONIAN } from "./templates";

export type ChallengeModule =
  | "Single-qubit gates"
  | "Multi-qubit gates"
  | "Protocols"
  | "Algorithms"
  | "Variational"
  | "Error correction & dynamic circuits"
  | "Teacher assignment";

type Op = Omit<CircuitGate, "id">;

export type ChallengeCheck =
  | { kind: "state"; reference: Op[]; blocks?: CustomGateDefinition[] }
  | { kind: "unitary"; reference: Op[]; blocks?: CustomGateDefinition[] }
  | { kind: "distribution"; qubits: number[]; target: Record<string, number> }
  | { kind: "probability-at-least"; qubits: number[]; outcome: string; value: number }
  | { kind: "bloch"; qubit: number; reference: Op[] }
  | { kind: "expectations"; terms: Array<{ observable: string; target?: number; atMost?: number }> };

export type Challenge = {
  id: string;
  module: ChallengeModule;
  title: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  goal: string;
  qubits: number;
  start?: Op[];
  /** Locked starting ops cannot be edited (e.g. an oracle or an injected error). */
  lockStart?: boolean;
  startBlocks?: CustomGateDefinition[];
  startParams?: Record<string, number>;
  /** Palette keys the learner may use (see gates.PALETTE). Undefined = all. */
  allowed?: string[];
  maxGates?: number;
  check: ChallengeCheck;
  hints: string[];
  solution: Op[];
  solutionBlocks?: CustomGateDefinition[];
  solutionParams?: Record<string, number>;
  explanation: string;
};

const g = (gate: PrimitiveGate, qubit: number, column: number, extra: Partial<Op> = {}): Op => ({ gate, qubit, column, ...extra });
const cx = (control: number, target: number, column: number): Op => g("X", target, column, { controls: [control] });
const p = (...params: GateParam[]) => ({ params });

export const CHALLENGES: Challenge[] = [
  /* ---------------- Single-qubit gates ---------------- */
  {
    id: "flip-to-one",
    module: "Single-qubit gates",
    title: "Flip the qubit",
    level: "Beginner",
    goal: "Every qubit starts in |0⟩. Prepare |1⟩.",
    qubits: 1,
    maxGates: 1,
    check: { kind: "state", reference: [g("X", 0, 0)] },
    hints: ["Which gate is the quantum NOT?"],
    solution: [g("X", 0, 0)],
    explanation: "X swaps the amplitudes of |0⟩ and |1⟩: it is a π rotation about the X axis of the Bloch sphere.",
  },
  {
    id: "plus-state",
    module: "Single-qubit gates",
    title: "Equal superposition",
    level: "Beginner",
    goal: "Prepare |+⟩ = (|0⟩ + |1⟩)/√2.",
    qubits: 1,
    maxGates: 1,
    check: { kind: "state", reference: [g("H", 0, 0)] },
    hints: ["One gate maps the Z basis to the X basis."],
    solution: [g("H", 0, 0)],
    explanation: "H|0⟩ = |+⟩. Measuring gives 0 or 1 with probability ½ each, yet |+⟩ is a definite state: measuring in the X basis always gives +.",
  },
  {
    id: "minus-state",
    module: "Single-qubit gates",
    title: "Relative phase",
    level: "Beginner",
    goal: "Prepare |−⟩ = (|0⟩ − |1⟩)/√2. It has the same probabilities as |+⟩. What differs?",
    qubits: 1,
    allowed: ["H", "X", "Z"],
    maxGates: 2,
    check: { kind: "state", reference: [g("X", 0, 0), g("H", 0, 1)] },
    hints: ["H|1⟩ = |−⟩.", "Alternatively, Z flips the sign of |1⟩."],
    solution: [g("X", 0, 0), g("H", 0, 1)],
    explanation: "|+⟩ and |−⟩ differ only in relative phase. Probabilities can't distinguish them, but an H before measuring turns them into |0⟩ and |1⟩.",
  },
  {
    id: "y-basis",
    module: "Single-qubit gates",
    title: "Point along +Y",
    level: "Beginner",
    goal: "Prepare |+i⟩ = (|0⟩ + i|1⟩)/√2, the Bloch vector pointing along +Y.",
    qubits: 1,
    allowed: ["H", "S", "SDG", "T", "TDG", "Z", "X"],
    maxGates: 2,
    check: { kind: "state", reference: [g("H", 0, 0), g("S", 0, 1)] },
    hints: ["Start from |+⟩ on the equator.", "S rotates the equator by 90° about Z."],
    solution: [g("H", 0, 0), g("S", 0, 1)],
    explanation: "S = diag(1, i) multiplies the |1⟩ amplitude by i, rotating |+⟩ a quarter turn to |+i⟩.",
  },
  {
    id: "x-from-hz",
    module: "Single-qubit gates",
    title: "X without X",
    level: "Intermediate",
    goal: "Build a circuit whose unitary equals X using only H and Z.",
    qubits: 1,
    allowed: ["H", "Z"],
    maxGates: 3,
    check: { kind: "unitary", reference: [g("X", 0, 0)] },
    hints: ["H swaps the roles of X and Z.", "Conjugate Z by H."],
    solution: [g("H", 0, 0), g("Z", 0, 1), g("H", 0, 2)],
    explanation: "HZH = X. Changing basis with H turns a phase flip into a bit flip, which is why phase errors and bit errors are equally dangerous.",
  },
  {
    id: "rotation-target",
    module: "Single-qubit gates",
    title: "One-third of the way down",
    level: "Intermediate",
    goal: "Prepare a state with P(1) = 1/4 and real, non-negative amplitudes: √3/2·|0⟩ + 1/2·|1⟩.",
    qubits: 1,
    check: { kind: "state", reference: [g("RY", 0, 0, p("pi/3"))] },
    hints: ["RY(θ)|0⟩ = cos(θ/2)|0⟩ + sin(θ/2)|1⟩.", "You need sin(θ/2) = 1/2. Type an expression such as pi/3 as the angle."],
    solution: [g("RY", 0, 0, p("pi/3"))],
    explanation: "RY(π/3) rotates the Bloch vector 60° from the north pole: P(1) = sin²(π/6) = 1/4.",
  },
  {
    id: "x-from-hs",
    module: "Single-qubit gates",
    title: "NOT from phases",
    level: "Intermediate",
    goal: "Turn |0⟩ into |1⟩ using only H and S.",
    qubits: 1,
    allowed: ["H", "S"],
    maxGates: 4,
    check: { kind: "state", reference: [g("X", 0, 0)] },
    hints: ["S·S = Z.", "Reuse the H–Z–H trick."],
    solution: [g("H", 0, 0), g("S", 0, 1), g("S", 0, 2), g("H", 0, 3)],
    explanation: "H S S H = H Z H = X. The Clifford group {H, S} already contains all Pauli gates.",
  },

  /* ---------------- Multi-qubit gates ---------------- */
  {
    id: "bell-phi-plus",
    module: "Multi-qubit gates",
    title: "Make a Bell pair",
    level: "Beginner",
    goal: "Prepare (|00⟩ + |11⟩)/√2.",
    qubits: 2,
    maxGates: 2,
    check: { kind: "state", reference: [g("H", 0, 0), cx(0, 1, 1)] },
    hints: ["Superpose the control first.", "Then copy its value with a CNOT."],
    solution: [g("H", 0, 0), cx(0, 1, 1)],
    explanation: "After H the control is (|0⟩+|1⟩)/√2; the CNOT correlates the target, giving an entangled state that can't be written as a product.",
  },
  {
    id: "bell-singlet",
    module: "Multi-qubit gates",
    title: "The singlet",
    level: "Intermediate",
    goal: "Prepare |Ψ−⟩ = (|01⟩ − |10⟩)/√2.",
    qubits: 2,
    maxGates: 4,
    check: { kind: "state", reference: [g("X", 0, 0), g("X", 1, 0), g("H", 0, 1), cx(0, 1, 2)] },
    hints: ["Start from |11⟩ instead of |00⟩.", "H on q0 then CNOT turns |11⟩ into |Ψ−⟩."],
    solution: [g("X", 0, 0), g("X", 1, 0), g("H", 0, 1), cx(0, 1, 2)],
    explanation: "The four Bell states are H·CNOT applied to |00⟩, |01⟩, |10⟩, |11⟩. The singlet is the only one that is antisymmetric under swapping the qubits.",
  },
  {
    id: "ghz-3",
    module: "Multi-qubit gates",
    title: "Three-way entanglement",
    level: "Beginner",
    goal: "Prepare the GHZ state (|000⟩ + |111⟩)/√2.",
    qubits: 3,
    maxGates: 3,
    check: { kind: "state", reference: [g("H", 0, 0), cx(0, 1, 1), cx(1, 2, 2)] },
    hints: ["Extend the Bell-pair recipe with another CNOT."],
    solution: [g("H", 0, 0), cx(0, 1, 1), cx(1, 2, 2)],
    explanation: "Measuring any one qubit of a GHZ state fixes all three. Losing one qubit destroys all entanglement, unlike the W state.",
  },
  {
    id: "w-state",
    module: "Multi-qubit gates",
    title: "The W state",
    level: "Advanced",
    goal: "Prepare W = (|001⟩ + |010⟩ + |100⟩)/√3 (equal positive amplitudes).",
    qubits: 3,
    check: {
      kind: "state",
      reference: [
        g("RY", 0, 0, p("2*acos(1/sqrt(3))")),
        g("H", 1, 1, { controls: [0] }),
        cx(1, 2, 2),
        cx(0, 1, 3),
        g("X", 0, 4),
      ],
    },
    hints: [
      "Put amplitude √(1/3) on one branch with RY on q0.",
      "Split the other branch evenly with a controlled-H.",
      "Use CNOTs and an X to move the single 1 into place.",
    ],
    solution: [
      g("RY", 0, 0, p("2*acos(1/sqrt(3))")),
      g("H", 1, 1, { controls: [0] }),
      cx(1, 2, 2),
      cx(0, 1, 3),
      g("X", 0, 4),
    ],
    explanation: "The W state keeps pairwise entanglement when one qubit is lost, and can't be turned into GHZ by local operations: they are inequivalent classes of 3-qubit entanglement.",
  },
  {
    id: "swap-from-cnots",
    module: "Multi-qubit gates",
    title: "SWAP from CNOTs",
    level: "Intermediate",
    goal: "Build a circuit whose unitary is SWAP, using only CNOT gates.",
    qubits: 2,
    allowed: ["CNOT"],
    maxGates: 3,
    check: { kind: "unitary", reference: [g("SWAP", 0, 0, { target2: 1 })] },
    hints: ["Think of the XOR swap trick: a ^= b; b ^= a; a ^= b.", "Alternate the direction of the CNOT."],
    solution: [cx(0, 1, 0), cx(1, 0, 1), cx(0, 1, 2)],
    explanation: "Three alternating CNOTs implement SWAP. On hardware without all-to-all connectivity, every SWAP the compiler inserts costs three CNOTs.",
  },
  {
    id: "cz-from-cnot",
    module: "Multi-qubit gates",
    title: "CZ from CNOT",
    level: "Intermediate",
    goal: "Build a controlled-Z using only H and CNOT.",
    qubits: 2,
    allowed: ["H", "CNOT"],
    maxGates: 3,
    check: { kind: "unitary", reference: [g("Z", 1, 0, { controls: [0] })] },
    hints: ["HXH = Z.", "Conjugate the target of a CNOT with H."],
    solution: [g("H", 1, 0), cx(0, 1, 1), g("H", 1, 2)],
    explanation: "Conjugating the target by H turns a controlled-X into a controlled-Z. Devices with native CZ (Google) and native CNOT (IBM) are equivalent up to single-qubit gates.",
  },
  {
    id: "toffoli-decomposition",
    module: "Multi-qubit gates",
    title: "Toffoli from Clifford + T",
    level: "Advanced",
    goal: "Build the Toffoli (CCX, target q2) using only H, T, T† and CNOT. The best known circuit uses 6 CNOTs and 7 T/T† gates.",
    qubits: 3,
    allowed: ["H", "T", "TDG", "CNOT"],
    maxGates: 16,
    check: { kind: "unitary", reference: [g("X", 2, 0, { controls: [0, 1] })] },
    hints: [
      "Start and end with H on the target.",
      "Interleave CNOTs from q1 and q0 onto q2 with T† and T on q2.",
      "Finish with a T on q1 and q0 and a controlled phase between q0 and q1 (CNOT, T†, CNOT).",
    ],
    solution: [
      g("H", 2, 0), cx(1, 2, 1), g("TDG", 2, 2), cx(0, 2, 3), g("T", 2, 4), cx(1, 2, 5), g("TDG", 2, 6),
      cx(0, 2, 7), g("T", 1, 8), g("T", 2, 8), g("H", 2, 9), cx(0, 1, 10), g("T", 0, 11), g("TDG", 1, 11), cx(0, 1, 12),
    ],
    explanation: "Clifford gates alone can be simulated efficiently on a classical computer; the T gate makes the set universal. T-count is the main cost metric in fault-tolerant compilation.",
  },

  /* ---------------- Protocols ---------------- */
  {
    id: "teleport",
    module: "Protocols",
    title: "Teleport a qubit",
    level: "Intermediate",
    goal: "q0 holds an unknown state (prepared by the locked RY). Move it onto q2 using a Bell pair, measurements and classically controlled corrections.",
    qubits: 3,
    start: [g("RY", 0, 0, p("1.1"))],
    lockStart: true,
    check: { kind: "bloch", qubit: 2, reference: [g("RY", 0, 0, p("1.1"))] },
    hints: [
      "Create a Bell pair between q1 and q2.",
      "Bell-measure q0 and q1: CNOT q0→q1, H on q0, then measure both.",
      "Apply X to q2 if c[1] = 1 and Z if c[0] = 1 (select a gate and set its condition in the inspector).",
    ],
    solution: [
      g("RY", 0, 0, p("1.1")), g("H", 1, 1), cx(1, 2, 2), cx(0, 1, 3), g("H", 0, 4), g("M", 0, 5), g("M", 1, 5),
      g("X", 2, 6, { condition: { qubit: 1, value: 1 } }), g("Z", 2, 7, { condition: { qubit: 0, value: 1 } }),
    ],
    explanation: "Two classical bits plus a shared Bell pair transfer one qubit. No information travels faster than light: without the bits, q2 is maximally mixed.",
  },
  {
    id: "superdense",
    module: "Protocols",
    title: "Send two bits with one qubit",
    level: "Intermediate",
    goal: "Alice and Bob share a Bell pair (locked). Encode the message 10 on q0, then decode so that measuring q0 q1 reads 10 with certainty.",
    qubits: 2,
    start: [g("H", 0, 0), cx(0, 1, 1)],
    lockStart: true,
    check: { kind: "distribution", qubits: [0, 1], target: { "10": 1 } },
    hints: ["The four Bell states are reachable from |Φ+⟩ with I, X, Z, XZ on one qubit.", "Bob decodes with CNOT q0→q1 then H on q0."],
    solution: [g("H", 0, 0), cx(0, 1, 1), g("Z", 0, 2), cx(0, 1, 3), g("H", 0, 4)],
    explanation: "Z on Alice's half maps |Φ+⟩ to |Φ−⟩, which Bob's Bell measurement decodes as 10. One qubit carries two bits only thanks to prior entanglement.",
  },

  /* ---------------- Algorithms ---------------- */
  {
    id: "bv-secret",
    module: "Algorithms",
    title: "Read the hidden string",
    level: "Intermediate",
    goal: "The locked oracle computes f(x) = s·x mod 2 into q3. Add gates so the input register q0 q1 q2 reads s with certainty after one query.",
    qubits: 4,
    start: [cx(0, 3, 3), cx(2, 3, 4)],
    lockStart: true,
    check: { kind: "distribution", qubits: [0, 1, 2], target: { "101": 1 } },
    hints: ["Put the ancilla q3 in |−⟩ (X then H) so the oracle kicks back a phase.", "Sandwich the oracle between H gates on q0–q2."],
    solution: [g("X", 3, 0), g("H", 0, 1), g("H", 1, 1), g("H", 2, 1), g("H", 3, 1), cx(0, 3, 3), cx(2, 3, 4), g("H", 0, 5), g("H", 1, 5), g("H", 2, 5)],
    explanation: "Phase kickback writes (−1)^{s·x} onto the superposition; the final Hadamards turn that phase pattern into |s⟩. Classically you need n queries.",
  },
  {
    id: "grover-10",
    module: "Algorithms",
    title: "Find |10⟩",
    level: "Intermediate",
    goal: "Use one Grover iteration (oracle + diffuser) on two qubits so that q0 q1 reads 10 with certainty.",
    qubits: 2,
    check: { kind: "distribution", qubits: [0, 1], target: { "10": 1 } },
    hints: [
      "Start in uniform superposition.",
      "Oracle for 10: X on q1, CZ, X on q1.",
      "Diffuser: H, X on both, CZ, X, H (or use the Diffuser block).",
    ],
    solution: [
      g("H", 0, 0), g("H", 1, 0), g("X", 1, 1), g("Z", 1, 2, { controls: [0] }), g("X", 1, 3),
      g("H", 0, 4), g("H", 1, 4), g("X", 0, 5), g("X", 1, 5), g("Z", 1, 6, { controls: [0] }), g("X", 0, 7), g("X", 1, 7), g("H", 0, 8), g("H", 1, 8),
    ],
    explanation: "With N = 4 a single iteration rotates the state exactly onto the marked item. In general ≈ π/4·√N iterations are needed: a quadratic speed-up.",
  },
  {
    id: "grover-3-blocks",
    module: "Algorithms",
    title: "Search 8 items",
    level: "Advanced",
    goal: "Find |011⟩ among 8 items with probability above 90%. Use the Oracle and Diffuser blocks from the Blocks section.",
    qubits: 3,
    check: { kind: "probability-at-least", qubits: [0, 1, 2], outcome: "011", value: 0.9 },
    hints: ["Two iterations are optimal for N = 8.", "Create a phase oracle block marking 011."],
    solution: [
      g("H", 0, 0), g("H", 1, 0), g("H", 2, 0),
      { gate: "BLOCK", blockId: "oracle-3-011", qubit: 0, column: 1 }, { gate: "BLOCK", blockId: "diffuser-3", qubit: 0, column: 2 },
      { gate: "BLOCK", blockId: "oracle-3-011", qubit: 0, column: 3 }, { gate: "BLOCK", blockId: "diffuser-3", qubit: 0, column: 4 },
    ],
    solutionBlocks: [builtinBlock("phase-oracle", 3, ["011"]), builtinBlock("grover-diffuser", 3)],
    explanation: "After two iterations P(011) ≈ 94.5%. A third iteration would overshoot and lower it: Grover is a rotation, not a monotone process.",
  },
  {
    id: "qft-2",
    module: "Algorithms",
    title: "Build the 2-qubit QFT",
    level: "Advanced",
    goal: "Build the 2-qubit quantum Fourier transform from H, controlled-phase and SWAP (no QFT block).",
    qubits: 2,
    allowed: ["H", "CP", "SWAP"],
    check: { kind: "unitary", reference: [{ gate: "BLOCK", blockId: "qft-2", qubit: 0, column: 0 }] },
    hints: ["H on q0, then a controlled phase of π/2 between q1 and q0.", "H on q1, then SWAP to reverse the output order."],
    solution: [g("H", 0, 0), g("P", 0, 1, { controls: [1], params: ["pi/2"] }), g("H", 1, 2), g("SWAP", 0, 3, { target2: 1 })],
    explanation: "The QFT uses O(n²) gates versus O(n·2ⁿ) for the classical FFT on 2ⁿ amplitudes, the source of the speed-ups in phase estimation and Shor's algorithm.",
  },
  {
    id: "qpe-s",
    module: "Algorithms",
    title: "Estimate a phase",
    level: "Advanced",
    goal: "S|1⟩ = e^{2πi·φ}|1⟩. Use two counting qubits (q0, q1) and q2 as the eigenstate to read φ: the counting register must read 01 (φ = 1/4).",
    qubits: 3,
    check: { kind: "distribution", qubits: [0, 1], target: { "01": 1 } },
    hints: [
      "Prepare q2 in |1⟩ and put q0, q1 in superposition.",
      "q1 controls S (= P(π/2)); q0 controls S² (= P(π)).",
      "Finish with an inverse QFT on q0, q1 (place a QFT block and tick Inverse).",
    ],
    solution: [
      g("X", 2, 0), g("H", 0, 0), g("H", 1, 0), g("P", 2, 1, { controls: [0], params: ["pi"] }), g("P", 2, 2, { controls: [1], params: ["pi/2"] }),
      { gate: "BLOCK", blockId: "qft-2", qubit: 0, column: 3, inverse: true },
    ],
    solutionBlocks: [builtinBlock("qft", 2)],
    explanation: "Controlled powers of U write φ into the Fourier basis; the inverse QFT reads it out as a binary fraction. With t counting qubits φ is resolved to t bits.",
  },

  /* ---------------- Variational ---------------- */
  {
    id: "vqe-h2",
    module: "Variational",
    title: "Find the H₂ ground energy",
    level: "Advanced",
    goal: "The locked ansatz has 4 parameters. Use the Optimize tab with the H₂ Hamiltonian to bring ⟨H⟩ below −1.85 Ha.",
    qubits: 2,
    start: [g("RY", 0, 0, p("t0")), g("RY", 1, 0, p("t1")), cx(0, 1, 1), g("RY", 0, 2, p("t2")), g("RY", 1, 2, p("t3"))],
    lockStart: true,
    startParams: { t0: 0, t1: 0, t2: 0, t3: 0 },
    check: { kind: "expectations", terms: [{ observable: H2_HAMILTONIAN, atMost: -1.85 }] },
    hints: ["Open Optimize, keep the Hamiltonian, choose Nelder–Mead and press Run.", "If it stalls, start from different parameter values."],
    solution: [g("RY", 0, 0, p("t0")), g("RY", 1, 0, p("t1")), cx(0, 1, 1), g("RY", 0, 2, p("t2")), g("RY", 1, 2, p("t3"))],
    solutionParams: { t0: 3.3518, t1: 3.1416, t2: 0, t3: 0 },
    explanation: "VQE splits the work: the quantum device prepares states and estimates ⟨H⟩, a classical optimiser chooses the next parameters. The variational principle guarantees ⟨H⟩ ≥ E₀.",
  },
  {
    id: "singlet-by-correlations",
    module: "Variational",
    title: "Specify a state by its correlations",
    level: "Intermediate",
    goal: "Prepare a 2-qubit state with ⟨Z0 Z1⟩ = −1, ⟨X0 X1⟩ = −1 and ⟨Y0 Y1⟩ = −1.",
    qubits: 2,
    check: {
      kind: "expectations",
      terms: [{ observable: "Z0 Z1", target: -1 }, { observable: "X0 X1", target: -1 }, { observable: "Y0 Y1", target: -1 }],
    },
    hints: ["Perfect anti-correlation in every basis: which Bell state is that?"],
    solution: [g("X", 0, 0), g("X", 1, 0), g("H", 0, 1), cx(0, 1, 2)],
    explanation: "Only the singlet |Ψ−⟩ is anti-correlated along every axis. It is rotationally invariant, which is why it appears in Bell tests.",
  },

  /* ---------------- Error correction & dynamic circuits ---------------- */
  {
    id: "fix-bit-flip",
    module: "Error correction & dynamic circuits",
    title: "Correct the bit flip",
    level: "Advanced",
    goal: "The locked part encodes RY(0.9)|0⟩ into q0 q1 q2 and then an error flips q2. Add syndrome extraction into ancillas q3, q4 and a correction so that q0 ends in RY(0.9)|0⟩ after decoding (CNOT q0→q2, CNOT q0→q1).",
    qubits: 5,
    start: [g("RY", 0, 0, p("0.9")), cx(0, 1, 1), cx(0, 2, 2), g("X", 2, 3)],
    lockStart: true,
    check: { kind: "bloch", qubit: 0, reference: [g("RY", 0, 0, p("0.9"))] },
    hints: [
      "Syndrome: q3 = q0 ⊕ q1, q4 = q1 ⊕ q2 (two CNOTs each).",
      "An error on q2 gives syndrome 01: flip q2 when q3 = 0 and q4 = 1 (Toffoli with an X before and after on q3), or measure the ancillas and use conditions.",
      "Decode with CNOT q0→q2 and CNOT q0→q1.",
    ],
    solution: [
      g("RY", 0, 0, p("0.9")), cx(0, 1, 1), cx(0, 2, 2), g("X", 2, 3),
      cx(0, 3, 4), cx(1, 3, 5), cx(1, 4, 6), cx(2, 4, 7),
      g("X", 3, 8), g("X", 2, 9, { controls: [3, 4] }), g("X", 3, 10),
      cx(0, 2, 11), cx(0, 1, 12),
    ],
    explanation: "The syndrome reveals which qubit flipped without revealing the encoded amplitudes, so the superposition survives. That is the core idea of every stabiliser code.",
  },
  {
    id: "reset-ancilla",
    module: "Error correction & dynamic circuits",
    title: "Recycle an ancilla",
    level: "Intermediate",
    goal: "q1 is entangled with q0 (locked). Return q1 to |0⟩ without disturbing q0's 50/50 statistics, so that q0 q1 reads 00 or 10.",
    qubits: 2,
    start: [g("H", 0, 0), cx(0, 1, 1)],
    lockStart: true,
    check: { kind: "distribution", qubits: [0, 1], target: { "00": 0.5, "10": 0.5 } },
    hints: ["The Reset gate (|0⟩) works.", "So does measuring q1 and applying X if c[1] = 1."],
    solution: [g("H", 0, 0), cx(0, 1, 1), g("RESET", 1, 2)],
    explanation: "Mid-circuit reset lets hardware reuse qubits, which is essential for repeated syndrome measurements in error correction.",
  },
];

/* ------------------------------------------------------------------ */
/* Checking                                                            */
/* ------------------------------------------------------------------ */

export type ChallengeResult = {
  passed: boolean;
  score: number;
  message: string;
  problems: string[];
};

function withIds(ops: Op[]): CircuitGate[] {
  return ops.map((op, index) => ({ ...op, id: `ref-${index}` }));
}

const CHECK_BLOCKS = [builtinBlock("qft", 2), builtinBlock("qft", 3)];

/** Palette key for an op, matching gates.PALETTE keys. */
export function paletteKey(op: CircuitGate): string {
  const n = normalizeGate(op);
  const c = n.controls?.length ?? 0;
  if (n.gate === "BLOCK") return "BLOCK";
  if (n.gate === "M" && n.basis) return `M${n.basis}`;
  if (c === 0) return n.gate;
  const map: Record<string, string> = {
    "X1": "CNOT", "Y1": "CY", "Z1": "CZ", "H1": "CH", "P1": "CP", "RX1": "CRX", "RY1": "CRY", "RZ1": "CRZ",
    "X2": "CCX", "Z2": "CCZ", "SWAP1": "CSWAP",
  };
  return map[`${n.gate}${c}`] ?? `${n.gate}+${c}C`;
}

function marginal(probabilities: number[], n: number, qubits: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  probabilities.forEach((pr, index) => {
    if (pr < 1e-12) return;
    const bits = index.toString(2).padStart(n, "0");
    const key = qubits.map((q) => bits[q]).join("");
    out[key] = (out[key] ?? 0) + pr;
  });
  return out;
}

export function checkChallenge(challenge: Challenge, doc: CircuitDocument): ChallengeResult {
  const problems: string[] = [];

  if (doc.qubits !== challenge.qubits) {
    return { passed: false, score: 0, message: `This challenge needs exactly ${challenge.qubits} qubit(s).`, problems: [] };
  }

  // Count only the learner's gates (exclude locked starting ops, M and barriers).
  const learnerOps = doc.ops.filter((op) => !op.id.startsWith("locked-"));
  const counted = learnerOps.filter((op) => op.gate !== "M" && op.gate !== "BARRIER");

  if (challenge.allowed) {
    const bad = [...new Set(counted.map(paletteKey).filter((key) => !challenge.allowed!.includes(key)))];
    if (bad.length) problems.push(`Not allowed here: ${bad.join(", ")}. Use only ${challenge.allowed.join(", ")}.`);
  }

  if (challenge.maxGates !== undefined && counted.length > challenge.maxGates) {
    problems.push(`Use at most ${challenge.maxGates} gate(s); you used ${counted.length}.`);
  }

  if (doc.noise) problems.push("Turn the noise model off for challenges.");

  let flat;
  try {
    flat = flattenCircuit(doc.ops, doc.blocks, doc.params);
  } catch (error) {
    return { passed: false, score: 0, message: error instanceof Error ? error.message : "The circuit can't be built.", problems };
  }

  const n = challenge.qubits;
  const result = simulate(n, flat);
  const check = challenge.check;
  let score = 0;
  let message = "";

  if (check.kind === "state") {
    const reference = simulate(n, flattenCircuit(withIds(check.reference), [...CHECK_BLOCKS, ...(check.blocks ?? [])]));
    const b = reference.branches[0];
    const target: Complex[] = Array.from(b.re, (re, i) => ({ re, im: b.im[i] }));
    score = resultFidelity(result, target);
    message = `State fidelity with the target: ${(score * 100).toFixed(2)}%`;
    if (score < 0.999) problems.push("The final state isn't the target yet (global phase doesn't matter).");
  } else if (check.kind === "unitary") {
    const mine = circuitUnitary(n, flat);
    const reference = circuitUnitary(n, flattenCircuit(withIds(check.reference), [...CHECK_BLOCKS, ...(check.blocks ?? [])]));
    if (!mine || !reference) {
      problems.push("Remove measurements and resets: this challenge compares unitaries.");
    } else {
      score = unitaryFidelity(mine, reference);
      message = `Unitary fidelity with the target: ${(score * 100).toFixed(2)}%`;
      if (score < 0.999) problems.push("Your circuit's unitary differs from the target (global phase is ignored). Try it on several inputs.");
    }
  } else if (check.kind === "distribution") {
    const got = marginal(result.probabilities, n, check.qubits);
    let tvd = 0;
    const keys = new Set([...Object.keys(got), ...Object.keys(check.target)]);
    keys.forEach((key) => (tvd += Math.abs((got[key] ?? 0) - (check.target[key] ?? 0))));
    tvd /= 2;
    score = 1 - tvd;
    message = `Distance from the target distribution: ${(tvd * 100).toFixed(2)}%`;
    if (tvd > 0.01) problems.push("The measured distribution of " + check.qubits.map((q) => `q${q}`).join(" ") + " isn't the target yet.");
  } else if (check.kind === "probability-at-least") {
    const got = marginal(result.probabilities, n, check.qubits)[check.outcome] ?? 0;
    score = Math.min(1, got / check.value);
    message = `P(${check.outcome}) = ${(got * 100).toFixed(1)}% (need ≥ ${(check.value * 100).toFixed(0)}%)`;
    if (got < check.value) problems.push(`P(${check.outcome}) is still below ${(check.value * 100).toFixed(0)}%.`);
  } else if (check.kind === "bloch") {
    const reference = simulate(n, flattenCircuit(withIds(check.reference)));
    const want = qubitReport(reference, 0).bloch;
    const got = qubitReport(result, check.qubit).bloch;
    const distance = Math.hypot(want.x - got.x, want.y - got.y, want.z - got.z);
    score = Math.max(0, 1 - distance / 2);
    message = `Bloch vector of q${check.qubit}: (${got.x.toFixed(3)}, ${got.y.toFixed(3)}, ${got.z.toFixed(3)}), target (${want.x.toFixed(3)}, ${want.y.toFixed(3)}, ${want.z.toFixed(3)})`;
    if (distance > 0.01) problems.push(`q${check.qubit} doesn't hold the target state yet.`);
  } else {
    const parts: string[] = [];
    let worst = 1;
    for (const term of check.terms) {
      let value: number;
      try {
        value = expectation(result, parseObservable(term.observable, n));
      } catch {
        problems.push(`Can't read observable ${term.observable}.`);
        continue;
      }
      const label = term.observable.length > 24 ? "⟨H⟩" : `⟨${term.observable}⟩`;
      parts.push(`${label} = ${value.toFixed(4)}`);
      if (term.target !== undefined && Math.abs(value - term.target) > 0.01) {
        problems.push(`${label} should be ${term.target}.`);
        worst = Math.min(worst, 1 - Math.abs(value - term.target) / 2);
      }
      if (term.atMost !== undefined && value > term.atMost) {
        problems.push(`${label} must be at most ${term.atMost}.`);
        worst = Math.min(worst, 0.5);
      }
    }
    score = worst;
    message = parts.join(" · ");
  }

  const passed = problems.length === 0;

  return {
    passed,
    score,
    message: passed ? `Solved! ${message}` : message,
    problems,
  };
}

/** Starting document for a challenge. Locked ops get ids prefixed "locked-". */
export function challengeDocument(challenge: Challenge): CircuitDocument {
  const ops = (challenge.start ?? []).map((op, index) => ({
    ...op,
    id: `${challenge.lockStart ? "locked" : "start"}-${index}`,
  }));
  const lastColumn = ops.reduce((max, op) => Math.max(max, op.column), -1);

  return {
    version: 2,
    name: challenge.title,
    qubits: challenge.qubits,
    columns: Math.max(10, lastColumn + 8),
    ops,
    blocks: challenge.startBlocks ?? [],
    params: { ...(challenge.startParams ?? {}) },
    noise: null,
    observable: challenge.check.kind === "expectations" && challenge.check.terms.length === 1 ? challenge.check.terms[0].observable : undefined,
  };
}

export function solutionDocument(challenge: Challenge): CircuitDocument {
  const ops = challenge.solution.map((op, index) => ({ ...op, id: `solution-${index}` }));
  const lastColumn = ops.reduce((max, op) => Math.max(max, op.column), -1);
  return {
    ...challengeDocument(challenge),
    columns: Math.max(10, lastColumn + 4),
    ops,
    blocks: [...(challenge.solutionBlocks ?? []), ...(challenge.startBlocks ?? [])],
    params: { ...(challenge.startParams ?? {}), ...(challenge.solutionParams ?? {}) },
  };
}

export const CHALLENGE_MODULES: ChallengeModule[] = [
  "Single-qubit gates",
  "Multi-qubit gates",
  "Protocols",
  "Algorithms",
  "Variational",
  "Error correction & dynamic circuits",
];
