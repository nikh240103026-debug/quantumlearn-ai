/**
 * Teacher-made assignments carried entirely in a share link
 * (#assignment=…). The teacher builds the reference circuit in the lab;
 * students get challenge mode with automatic checking.
 */

import type { CircuitDocument, CircuitGate } from "./types";
import type { Challenge } from "./challenges";
import { PALETTE } from "./gates";
import { MAX_QUBITS, flattenCircuit, fromBase64Url, sanitizeOp, toBase64Url } from "./circuit";
import { simulate } from "./engine";

export type AssignmentCheck = "state" | "unitary" | "distribution";

export type Assignment = {
  v: 1;
  title: string;
  goal: string;
  qubits: number;
  check: AssignmentCheck;
  /** distribution checks: which qubits are compared. */
  measured?: number[];
  /** Reference solution, flattened (numbers only, no blocks). */
  reference: CircuitGate[];
  /** Locked starting gates (also flattened). */
  start: CircuitGate[];
  allowed?: string[];
  maxGates?: number;
  hints: string[];
  explanation: string;
  showSolution: boolean;
};

const PALETTE_KEYS = new Set(PALETTE.map((p) => p.key));

/** Build an assignment from the teacher's current circuit. */
export function createAssignment(
  doc: CircuitDocument,
  options: {
    title: string;
    goal: string;
    check: AssignmentCheck;
    measured?: number[];
    startColumns: number;
    allowed?: string[];
    maxGates?: number;
    hints: string[];
    explanation: string;
    showSolution: boolean;
  },
): Assignment {
  const strip = (ops: CircuitGate[]) =>
    flattenCircuit(ops, doc.blocks, doc.params).map(({ id: _id, ...rest }) => ({ ...rest, id: "" }) as CircuitGate);

  const reference = strip(doc.ops);
  const start = options.startColumns > 0 ? strip(doc.ops.filter((op) => op.column < options.startColumns)) : [];

  return {
    v: 1,
    title: options.title.trim().slice(0, 120) || "Assignment",
    goal: options.goal.trim().slice(0, 1500),
    qubits: doc.qubits,
    check: options.check,
    measured: options.check === "distribution" ? options.measured : undefined,
    reference,
    start,
    allowed: options.allowed?.length ? options.allowed : undefined,
    maxGates: options.maxGates,
    hints: options.hints.map((h) => h.trim()).filter(Boolean).slice(0, 8),
    explanation: options.explanation.trim().slice(0, 1500),
    showSolution: options.showSolution,
  };
}

export function encodeAssignment(assignment: Assignment): string {
  const compact = {
    ...assignment,
    reference: assignment.reference.map(({ id: _id, ...rest }) => rest),
    start: assignment.start.map(({ id: _id, ...rest }) => rest),
  };
  return toBase64Url(JSON.stringify(compact));
}

/** Parse an untrusted assignment link. Throws with a readable message. */
export function decodeAssignment(encoded: string): Assignment {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(fromBase64Url(encoded)) as Record<string, unknown>;
  } catch {
    throw new Error("This assignment link is damaged.");
  }

  const qubits = Number(raw.qubits);
  if (!Number.isInteger(qubits) || qubits < 1 || qubits > MAX_QUBITS) throw new Error("This assignment link is damaged.");

  const ops = (value: unknown) =>
    (Array.isArray(value) ? value : [])
      .slice(0, 2000)
      .map((op, i) => sanitizeOp(op, qubits) && { ...sanitizeOp(op, qubits)!, id: `a${i}` })
      .filter((op): op is CircuitGate => Boolean(op));

  const check = raw.check === "unitary" || raw.check === "distribution" ? raw.check : "state";
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");

  return {
    v: 1,
    title: text(raw.title, 120) || "Assignment",
    goal: text(raw.goal, 1500),
    qubits,
    check,
    measured: Array.isArray(raw.measured) ? raw.measured.filter((q): q is number => Number.isInteger(q) && q >= 0 && q < qubits) : undefined,
    reference: ops(raw.reference),
    start: ops(raw.start),
    allowed: Array.isArray(raw.allowed) ? raw.allowed.filter((k): k is string => typeof k === "string" && PALETTE_KEYS.has(k)) : undefined,
    maxGates: Number.isInteger(raw.maxGates) && (raw.maxGates as number) > 0 ? (raw.maxGates as number) : undefined,
    hints: Array.isArray(raw.hints) ? raw.hints.filter((h): h is string => typeof h === "string").map((h) => h.slice(0, 300)).slice(0, 8) : [],
    explanation: text(raw.explanation, 1500),
    showSolution: raw.showSolution === true,
  };
}

/** Turn an assignment into a challenge the lab's challenge mode can run. */
export function assignmentToChallenge(assignment: Assignment, id: string): Challenge {
  const strip = (ops: CircuitGate[]) => ops.map(({ id: _id, ...rest }) => rest);
  const measured = assignment.measured?.length ? assignment.measured : Array.from({ length: assignment.qubits }, (_, q) => q);

  let check: Challenge["check"];
  if (assignment.check === "unitary") {
    check = { kind: "unitary", reference: strip(assignment.reference) };
  } else if (assignment.check === "distribution") {
    // Target distribution: the reference circuit's outcome probabilities on the measured qubits.
    const result = simulate(assignment.qubits, flattenCircuit(assignment.reference.map((op, i) => ({ ...op, id: `r${i}` }))));
    const target: Record<string, number> = {};
    result.probabilities.forEach((p, index) => {
      if (p < 1e-9) return;
      const bits = index.toString(2).padStart(assignment.qubits, "0");
      const key = measured.map((q) => bits[q]).join("");
      target[key] = (target[key] ?? 0) + p;
    });
    check = { kind: "distribution", qubits: measured, target };
  } else {
    check = { kind: "state", reference: strip(assignment.reference) };
  }

  return {
    id,
    module: "Teacher assignment",
    title: assignment.title,
    level: "Intermediate",
    goal: assignment.goal || "Build the circuit your teacher described.",
    qubits: assignment.qubits,
    start: strip(assignment.start),
    lockStart: assignment.start.length > 0,
    allowed: assignment.allowed,
    maxGates: assignment.maxGates,
    check,
    hints: assignment.hints,
    solution: assignment.showSolution ? strip(assignment.reference) : strip(assignment.start),
    explanation: assignment.explanation || "Well done.",
  };
}

export const ASSIGNMENT_HASH = "assignment";
