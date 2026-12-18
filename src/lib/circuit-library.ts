/*
 * The public circuit library: one page per Quantum Lab template, at
 * /quantum-lab/circuits/<id>. Everything on a page comes from the template
 * itself: the diagram, the simulated outcomes and the code in Qiskit, Cirq,
 * PennyLane and OpenQASM, so a page always matches what the lab runs.
 */

import { GLOSSARY } from "@/data/glossary";
import { flattenCircuit } from "@/lib/quantum/circuit";
import { generateCirqCode, generatePennyLaneCode, generateQiskitCode } from "@/lib/quantum/codegen";
import { circuitSvg } from "@/lib/quantum/diagram";
import { basisLabel, simulate } from "@/lib/quantum/engine";
import { exportQasm3 } from "@/lib/quantum/qasm";
import { getTemplate, QUANTUM_TEMPLATES, type QuantumTemplate, type TemplateCategory } from "@/lib/quantum/templates";

export const CIRCUITS = QUANTUM_TEMPLATES;

export const CIRCUIT_CATEGORIES: readonly { name: TemplateCategory; blurb: string }[] = [
  { name: "Foundations", blurb: "One qubit: superposition, rotations and phase." },
  { name: "Entanglement & protocols", blurb: "Bell and GHZ states, teleportation, superdense coding and the swap test." },
  { name: "Oracle algorithms", blurb: "Deutsch–Jozsa, Bernstein–Vazirani, Simon and Grover's search." },
  { name: "Fourier & phase estimation", blurb: "The quantum Fourier transform, phase estimation and Shor's algorithm." },
  { name: "Variational", blurb: "VQE and QAOA: quantum circuits tuned by a classical optimiser." },
  { name: "Error correction", blurb: "Bit-flip, phase-flip and Shor's 9-qubit codes." },
  { name: "Noise", blurb: "What real hardware does to a circuit." },
];

export const circuitPath = (id: string) => `/quantum-lab/circuits/${id}`;
export const labPath = (id: string) => `/quantum-lab?template=${encodeURIComponent(id)}`;

/** Glossary entry for each concept word a template lists, where there is one. */
const CONCEPT_TERMS: Record<string, string> = {
  superposition: "superposition",
  hadamard: "hadamard-gate",
  "born rule": "born-rule",
  "bloch sphere": "bloch-sphere",
  "relative phase": "relative-phase",
  "phase kickback": "phase-kickback",
  oracle: "oracle",
  oracles: "oracle",
  "phase oracle": "oracle",
  entanglement: "entanglement",
  cnot: "cnot",
  teleportation: "quantum-teleportation",
  "superdense coding": "superdense-coding",
  "amplitude amplification": "grovers-algorithm",
  qft: "quantum-fourier-transform",
  "inverse qft": "quantum-fourier-transform",
  "phase estimation": "quantum-phase-estimation",
  "order finding": "shors-algorithm",
  vqe: "vqe",
  ansatz: "ansatz",
  qaoa: "qaoa",
  "cost hamiltonian": "hamiltonian",
  unitarity: "unitary",
  "repetition code": "quantum-error-correction",
  syndrome: "quantum-error-correction",
  stabilisers: "quantum-error-correction",
  decoherence: "decoherence",
  nisq: "nisq",
  fidelity: "fidelity",
  "depolarizing noise": "noise",
  "mid-circuit measurement": "measurement",
  "readout error": "measurement",
};

export type Concept = { name: string; href?: string };

export function conceptsOf(template: QuantumTemplate): Concept[] {
  return template.concepts.map((name) => {
    const slug = CONCEPT_TERMS[name.toLowerCase()];
    return slug && GLOSSARY.some((term) => term.slug === slug) ? { name, href: `/glossary/${slug}` } : { name };
  });
}

export type Outcome = { bits: string; probability: number };

export type CircuitCode = { id: "qiskit" | "cirq" | "pennylane" | "qasm"; label: string; language: string; source: string };

export type CircuitPage = {
  template: QuantumTemplate;
  svg: string;
  /** Most likely results of measuring every qubit at the end, most likely first. */
  outcomes: Outcome[];
  /** How many basis states have a chance of 0.1 % or more. */
  possible: number;
  noisy: boolean;
  operations: number;
  code: CircuitCode[];
  concepts: Concept[];
  related: QuantumTemplate[];
};

const SHOWN_OUTCOMES = 8;

function attempt(make: () => string): string | null {
  try {
    return make();
  } catch {
    return null;
  }
}

export function circuitPage(id: string): CircuitPage | null {
  const template = getTemplate(id);
  if (!template) return null;
  const doc = template.document;

  const flat = flattenCircuit(doc.ops, doc.blocks, doc.params);
  // Fixed draws, so a page is the same on every build.
  const result = simulate(doc.qubits, flat, { noise: doc.noise, random: () => 0.5 });
  const likely = result.probabilities
    .map((probability, index) => ({ bits: basisLabel(index, doc.qubits), probability }))
    .filter((outcome) => outcome.probability >= 0.001)
    .sort((a, b) => b.probability - a.probability);

  const context = { blocks: doc.blocks, params: doc.params };
  const code = [
    { id: "qiskit", label: "Qiskit", language: "python", source: attempt(() => generateQiskitCode(doc.qubits, doc.ops, context)) },
    { id: "cirq", label: "Cirq", language: "python", source: attempt(() => generateCirqCode(doc.qubits, doc.ops, context)) },
    { id: "pennylane", label: "PennyLane", language: "python", source: attempt(() => generatePennyLaneCode(doc.qubits, doc.ops, context)) },
    { id: "qasm", label: "OpenQASM 3", language: "qasm", source: attempt(() => exportQasm3(doc.qubits, doc.ops, doc.blocks, doc.params)) },
  ].filter((item): item is CircuitCode => Boolean(item.source));

  const sameCategory = CIRCUITS.filter((other) => other.category === template.category && other.id !== id);
  const others = CIRCUITS.filter((other) => other.category !== template.category && other.level === template.level);

  return {
    template,
    svg: circuitSvg(doc, "dark"),
    outcomes: likely.slice(0, SHOWN_OUTCOMES),
    possible: likely.length,
    noisy: result.noisy,
    operations: flat.length,
    code,
    concepts: conceptsOf(template),
    related: [...sameCategory, ...others].slice(0, 4),
  };
}

/** "Grover search (2 qubits)" → title for search results and the page. */
export function circuitTitle(template: QuantumTemplate): string {
  return `${template.name}: quantum circuit, code and simulation`;
}
