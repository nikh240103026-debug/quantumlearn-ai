/**
 * QuantumLearn simulation engine.
 *
 * Three exact-or-honest modes, chosen automatically:
 *
 *  - "vector":     noiseless statevector. Mid-circuit measurements are
 *                  tracked as weighted branches (each with its own
 *                  classical register), so probabilities stay exact.
 *  - "density":    noisy circuits up to MAX_DENSITY_QUBITS. vec(ρ) is
 *                  treated as a 2n-qubit vector (row bits high, column
 *                  bits low), so the same kernels apply U on rows and
 *                  conj(U) on columns. Exact.
 *  - "trajectory": noisy circuits above that size. Monte Carlo quantum
 *                  trajectories; probabilities are an estimate and the
 *                  result is flagged `approximate`.
 *
 * Convention everywhere: qubit 0 is the leftmost bit / MSB of a basis
 * index, |q0 q1 … q(n-1)⟩.
 */

import type { Complex, NoiseModel, PrimitiveOp } from "./types";
import { GATE_INFO, gateMatrix, type Matrix, type PrimitiveGate } from "./gates";
import { conditionMet } from "./circuit";

export const MAX_DENSITY_QUBITS = 8;
const MAX_BRANCHES = 1024;
const EPS = 1e-12;
const DEFAULT_TRAJECTORIES = 256;

export type SimulationMode = "vector" | "density" | "trajectory";

export type Branch = {
  weight: number;
  re: Float64Array;
  im: Float64Array;
  /** Classical bit per qubit (written by M). */
  bits: Uint8Array;
};

export type EngineResult = {
  qubits: number;
  mode: SimulationMode;
  branches: Branch[];
  /** Exact (or estimated, if `approximate`) populations of the final state. */
  probabilities: number[];
  /** Distribution of the classical register written by M gates. */
  classical: Record<string, number>;
  collapsed: boolean;
  approximate: boolean;
  noisy: boolean;
};

export type EngineOptions = {
  noise?: NoiseModel | null;
  random?: () => number;
  trajectories?: number;
  /** Force density-matrix mode even without noise (used by tests). */
  forceDensity?: boolean;
};

/* ------------------------------------------------------------------ */
/* Kernels on a big-endian vector of `width` qubits                    */
/* ------------------------------------------------------------------ */

function maskOf(position: number, width: number): number {
  return 1 << (width - 1 - position);
}

/** In-place 2x2 matrix on one target, optional control mask. */
function apply1(
  re: Float64Array,
  im: Float64Array,
  m: Matrix,
  target: number,
  controlMask: number,
  conjugate: boolean,
) {
  const s = conjugate ? -1 : 1;
  const m00r = m[0], m00i = s * m[1];
  const m01r = m[2], m01i = s * m[3];
  const m10r = m[4], m10i = s * m[5];
  const m11r = m[6], m11i = s * m[7];
  const length = re.length;

  for (let i = 0; i < length; i++) {
    if (i & target) continue;
    if ((i & controlMask) !== controlMask) continue;

    const j = i | target;
    const ar = re[i], ai = im[i];
    const br = re[j], bi = im[j];

    re[i] = m00r * ar - m00i * ai + m01r * br - m01i * bi;
    im[i] = m00r * ai + m00i * ar + m01r * bi + m01i * br;
    re[j] = m10r * ar - m10i * ai + m11r * br - m11i * bi;
    im[j] = m10r * ai + m10i * ar + m11r * bi + m11i * br;
  }
}

/** In-place 4x4 matrix on two targets (t1 = high bit of the 4x4 index). */
function apply2(
  re: Float64Array,
  im: Float64Array,
  m: Matrix,
  t1: number,
  t2: number,
  controlMask: number,
  conjugate: boolean,
) {
  const s = conjugate ? -1 : 1;
  const length = re.length;
  const vr = new Float64Array(4);
  const vi = new Float64Array(4);
  const idx = new Int32Array(4);

  for (let i = 0; i < length; i++) {
    if (i & t1 || i & t2) continue;
    if ((i & controlMask) !== controlMask) continue;

    idx[0] = i;
    idx[1] = i | t2;
    idx[2] = i | t1;
    idx[3] = i | t1 | t2;

    for (let k = 0; k < 4; k++) {
      vr[k] = re[idx[k]];
      vi[k] = im[idx[k]];
    }

    for (let row = 0; row < 4; row++) {
      let sr = 0;
      let si = 0;

      for (let col = 0; col < 4; col++) {
        const mr = m[(row * 4 + col) * 2];
        const mi = s * m[(row * 4 + col) * 2 + 1];
        sr += mr * vr[col] - mi * vi[col];
        si += mr * vi[col] + mi * vr[col];
      }

      re[idx[row]] = sr;
      im[idx[row]] = si;
    }
  }
}

function unitaryMatrix(op: PrimitiveOp): Matrix {
  return gateMatrix(op.gate as PrimitiveGate, op.params ?? [], op.matrix);
}

function isTwoTarget(op: PrimitiveOp): boolean {
  return op.target2 !== undefined && GATE_INFO[op.gate as PrimitiveGate]?.targets === 2;
}

/** Apply a unitary op to a state of `n` qubits (vector) or vec(ρ) (density). */
function applyUnitary(
  re: Float64Array,
  im: Float64Array,
  op: PrimitiveOp,
  n: number,
  density: boolean,
  matrix: Matrix = unitaryMatrix(op),
) {
  const width = density ? 2 * n : n;
  const controls = op.controls ?? [];

  // Row side (or the whole vector).
  let controlMask = 0;
  for (const q of controls) controlMask |= maskOf(q, width);

  if (isTwoTarget(op)) {
    apply2(re, im, matrix, maskOf(op.qubit, width), maskOf(op.target2!, width), controlMask, false);
  } else {
    apply1(re, im, matrix, maskOf(op.qubit, width), controlMask, false);
  }

  if (!density) return;

  // Column side: conj(U) on qubit positions n + q.
  let columnMask = 0;
  for (const q of controls) columnMask |= maskOf(n + q, width);

  if (isTwoTarget(op)) {
    apply2(re, im, matrix, maskOf(n + op.qubit, width), maskOf(n + op.target2!, width), columnMask, true);
  } else {
    apply1(re, im, matrix, maskOf(n + op.qubit, width), columnMask, true);
  }
}

/* ------------------------------------------------------------------ */
/* Noise channels (single-qubit Kraus sets)                            */
/* ------------------------------------------------------------------ */

type Kraus = Matrix[];

function m2(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): Matrix {
  return Float64Array.from([...a, ...b, ...c, ...d]);
}

function depolarizingKraus(p: number): Kraus {
  const a = Math.sqrt(Math.max(0, 1 - (3 * p) / 4));
  const b = Math.sqrt(p / 4);
  return [
    m2([a, 0], [0, 0], [0, 0], [a, 0]),
    m2([0, 0], [b, 0], [b, 0], [0, 0]),
    m2([0, 0], [0, -b], [0, b], [0, 0]),
    m2([b, 0], [0, 0], [0, 0], [-b, 0]),
  ];
}

function amplitudeDampingKraus(gamma: number): Kraus {
  return [
    m2([1, 0], [0, 0], [0, 0], [Math.sqrt(1 - gamma), 0]),
    m2([0, 0], [Math.sqrt(gamma), 0], [0, 0], [0, 0]),
  ];
}

function phaseDampingKraus(lambda: number): Kraus {
  return [
    m2([1, 0], [0, 0], [0, 0], [Math.sqrt(1 - lambda), 0]),
    m2([0, 0], [0, 0], [0, 0], [Math.sqrt(lambda), 0]),
  ];
}

/** ρ → Σ K ρ K† on qubit q, working block by block on vec(ρ). */
function applyKrausDensity(
  re: Float64Array,
  im: Float64Array,
  n: number,
  q: number,
  kraus: Kraus,
) {
  const width = 2 * n;
  const rowMask = maskOf(q, width);
  const colMask = maskOf(n + q, width);
  const length = re.length;
  const br = new Float64Array(4);
  const bi = new Float64Array(4);
  const outR = new Float64Array(4);
  const outI = new Float64Array(4);
  const tr = new Float64Array(4);
  const ti = new Float64Array(4);

  for (let i = 0; i < length; i++) {
    if (i & rowMask || i & colMask) continue;

    // Block entries: [r0c0, r0c1, r1c0, r1c1]
    const index = [i, i | colMask, i | rowMask, i | rowMask | colMask];

    for (let k = 0; k < 4; k++) {
      br[k] = re[index[k]];
      bi[k] = im[index[k]];
      outR[k] = 0;
      outI[k] = 0;
    }

    for (const K of kraus) {
      // T = K · B
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          let sr = 0;
          let si = 0;

          for (let k = 0; k < 2; k++) {
            const kr = K[(r * 2 + k) * 2];
            const ki = K[(r * 2 + k) * 2 + 1];
            const vr = br[k * 2 + c];
            const vi = bi[k * 2 + c];
            sr += kr * vr - ki * vi;
            si += kr * vi + ki * vr;
          }

          tr[r * 2 + c] = sr;
          ti[r * 2 + c] = si;
        }
      }

      // out += T · K†
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          let sr = 0;
          let si = 0;

          for (let k = 0; k < 2; k++) {
            // (K†)[k][c] = conj(K[c][k])
            const kr = K[(c * 2 + k) * 2];
            const ki = -K[(c * 2 + k) * 2 + 1];
            const vr = tr[r * 2 + k];
            const vi = ti[r * 2 + k];
            sr += vr * kr - vi * ki;
            si += vr * ki + vi * kr;
          }

          outR[r * 2 + c] += sr;
          outI[r * 2 + c] += si;
        }
      }
    }

    for (let k = 0; k < 4; k++) {
      re[index[k]] = outR[k];
      im[index[k]] = outI[k];
    }
  }
}

/** One stochastic Kraus jump on a statevector (trajectory mode). */
function applyKrausTrajectory(
  re: Float64Array,
  im: Float64Array,
  n: number,
  q: number,
  kraus: Kraus,
  random: () => number,
) {
  const target = maskOf(q, n);
  const draw = random();
  let cumulative = 0;

  for (let k = 0; k < kraus.length; k++) {
    const nextRe = re.slice();
    const nextIm = im.slice();
    apply1(nextRe, nextIm, kraus[k], target, 0, false);

    let norm = 0;
    for (let i = 0; i < nextRe.length; i++) norm += nextRe[i] ** 2 + nextIm[i] ** 2;

    cumulative += norm;

    if (draw < cumulative || k === kraus.length - 1) {
      if (norm < EPS) continue;
      const scale = 1 / Math.sqrt(norm);
      for (let i = 0; i < re.length; i++) {
        re[i] = nextRe[i] * scale;
        im[i] = nextIm[i] * scale;
      }
      return;
    }
  }
}

function noiseChannels(noise: NoiseModel, touched: number): Kraus[] {
  const channels: Kraus[] = [];
  const p = touched > 1 ? noise.depolarizing2q : noise.depolarizing1q;

  if (p > 0) channels.push(depolarizingKraus(p));
  if (noise.amplitudeDamping > 0) channels.push(amplitudeDampingKraus(noise.amplitudeDamping));
  if (noise.phaseDamping > 0) channels.push(phaseDampingKraus(noise.phaseDamping));

  return channels;
}

export function noiseIsActive(noise: NoiseModel | null | undefined): noise is NoiseModel {
  return Boolean(
    noise &&
      (noise.depolarizing1q > 0 ||
        noise.depolarizing2q > 0 ||
        noise.amplitudeDamping > 0 ||
        noise.phaseDamping > 0 ||
        noise.readout > 0),
  );
}

function touchedQubits(op: PrimitiveOp): number[] {
  return [
    ...(op.controls ?? []),
    op.qubit,
    ...(op.target2 !== undefined ? [op.target2] : []),
  ];
}

/* ------------------------------------------------------------------ */
/* Measurement and reset                                               */
/* ------------------------------------------------------------------ */

/** Probability of `outcome` on qubit q and the normalised projected state. */
function project(
  branch: Branch,
  q: number,
  n: number,
  outcome: 0 | 1,
  density: boolean,
): { probability: number; re: Float64Array; im: Float64Array } {
  const re = branch.re;
  const im = branch.im;
  let probability = 0;

  if (density) {
    const dim = 1 << n;
    const mask = maskOf(q, n);

    for (let r = 0; r < dim; r++) {
      if (((r & mask) !== 0) === (outcome === 1)) {
        probability += re[r * dim + r];
      }
    }

    const nextRe = new Float64Array(re.length);
    const nextIm = new Float64Array(im.length);

    if (probability > EPS) {
      for (let r = 0; r < dim; r++) {
        if (((r & mask) !== 0) !== (outcome === 1)) continue;
        for (let c = 0; c < dim; c++) {
          if (((c & mask) !== 0) !== (outcome === 1)) continue;
          nextRe[r * dim + c] = re[r * dim + c] / probability;
          nextIm[r * dim + c] = im[r * dim + c] / probability;
        }
      }
    }

    return { probability: Math.max(0, probability), re: nextRe, im: nextIm };
  }

  const mask = maskOf(q, n);

  for (let i = 0; i < re.length; i++) {
    if (((i & mask) !== 0) === (outcome === 1)) {
      probability += re[i] * re[i] + im[i] * im[i];
    }
  }

  const nextRe = new Float64Array(re.length);
  const nextIm = new Float64Array(im.length);

  if (probability > EPS) {
    const scale = 1 / Math.sqrt(probability);

    for (let i = 0; i < re.length; i++) {
      if (((i & mask) !== 0) === (outcome === 1)) {
        nextRe[i] = re[i] * scale;
        nextIm[i] = im[i] * scale;
      }
    }
  }

  return { probability, re: nextRe, im: nextIm };
}

const X_MATRIX = gateMatrix("X");

function flipQubit(re: Float64Array, im: Float64Array, q: number, n: number, density: boolean) {
  applyUnitary(re, im, { id: "x", gate: "X", qubit: q, column: 0 }, n, density, X_MATRIX);
}

/** Rounded content hash so equal branches can be merged. */
function branchKey(branch: Branch): string {
  let h1 = 2166136261;
  let h2 = 5381;

  const mix = (value: number) => {
    const v = Math.round(value * 1e8) | 0;
    h1 = Math.imul(h1 ^ v, 16777619);
    h2 = (Math.imul(h2, 33) ^ v) | 0;
  };

  for (let i = 0; i < branch.re.length; i++) {
    mix(branch.re[i]);
    mix(branch.im[i]);
  }

  return `${branch.bits.join("")}:${h1 >>> 0}:${h2 >>> 0}`;
}

function mergeBranches(branches: Branch[]): Branch[] {
  if (branches.length < 2) return branches;

  const merged = new Map<string, Branch>();

  for (const branch of branches) {
    const key = branchKey(branch);
    const existing = merged.get(key);

    if (existing) existing.weight += branch.weight;
    else merged.set(key, branch);
  }

  return [...merged.values()];
}

/* ------------------------------------------------------------------ */
/* Main simulation                                                     */
/* ------------------------------------------------------------------ */

function initialBranch(n: number, density: boolean): Branch {
  const size = density ? 1 << (2 * n) : 1 << n;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  re[0] = 1;
  return { weight: 1, re, im, bits: new Uint8Array(n) };
}

function populations(branch: Branch, n: number, density: boolean): Float64Array {
  const dim = 1 << n;
  const out = new Float64Array(dim);

  if (density) {
    for (let i = 0; i < dim; i++) out[i] = Math.max(0, branch.re[i * dim + i]);
  } else {
    for (let i = 0; i < dim; i++) out[i] = branch.re[i] ** 2 + branch.im[i] ** 2;
  }

  return out;
}

function runExactOrDensity(
  n: number,
  ops: PrimitiveOp[],
  density: boolean,
  noise: NoiseModel | null,
  random: () => number,
): Omit<EngineResult, "probabilities" | "classical" | "noisy" | "mode" | "qubits"> {
  let branches: Branch[] = [initialBranch(n, density)];
  let collapsed = false;
  let approximate = false;
  const readout = noise?.readout ?? 0;

  for (const op of ops) {
    if (op.gate === "BARRIER") continue;

    if (op.gate === "M") {
      collapsed = true;
      const next: Branch[] = [];
      const sampling = approximate || branches.length * 2 > MAX_BRANCHES;

      for (const branch of branches) {
        const zero = project(branch, op.qubit, n, 0, density);
        const one = project(branch, op.qubit, n, 1, density);

        const outcomes: Array<[0 | 1, typeof zero]> = [];

        if (sampling) {
          approximate = true;
          const total = zero.probability + one.probability;
          outcomes.push(random() * total < zero.probability ? [0, zero] : [1, one]);
        } else {
          outcomes.push([0, zero], [1, one]);
        }

        for (const [outcome, projected] of outcomes) {
          const weight = sampling ? branch.weight : branch.weight * projected.probability;
          if (weight <= EPS || projected.probability <= EPS) continue;

          let used = false;

          const record = (bit: 0 | 1, share: number) => {
            if (share <= 0) return;
            const bits = branch.bits.slice();
            bits[op.qubit] = bit;
            // Branches are updated in place later (conditions), so two
            // branches must never share the same arrays.
            const re = used ? projected.re.slice() : projected.re;
            const im = used ? projected.im.slice() : projected.im;
            used = true;
            next.push({ weight: weight * share, re, im, bits });
          };

          if (readout > 0 && !sampling) {
            record(outcome, 1 - readout);
            record((1 - outcome) as 0 | 1, readout);
          } else if (readout > 0) {
            record(random() < readout ? ((1 - outcome) as 0 | 1) : outcome, 1);
          } else {
            record(outcome, 1);
          }
        }
      }

      branches = mergeBranches(next);
      continue;
    }

    if (op.gate === "RESET") {
      collapsed = true;

      if (density) {
        // Non-selective reset: K0 = |0⟩⟨0|, K1 = |0⟩⟨1|.
        for (const branch of branches) {
          const zero = project(branch, op.qubit, n, 0, true);
          const one = project(branch, op.qubit, n, 1, true);
          flipQubit(one.re, one.im, op.qubit, n, true);
          for (let i = 0; i < branch.re.length; i++) {
            branch.re[i] = zero.re[i] * zero.probability + one.re[i] * one.probability;
            branch.im[i] = zero.im[i] * zero.probability + one.im[i] * one.probability;
          }
        }
        continue;
      }

      const next: Branch[] = [];
      const sampling = approximate || branches.length * 2 > MAX_BRANCHES;

      for (const branch of branches) {
        const zero = project(branch, op.qubit, n, 0, false);
        const one = project(branch, op.qubit, n, 1, false);
        flipQubit(one.re, one.im, op.qubit, n, false);

        if (sampling) {
          approximate = true;
          const pick = random() * (zero.probability + one.probability) < zero.probability ? zero : one;
          next.push({ weight: branch.weight, re: pick.re, im: pick.im, bits: branch.bits });
          continue;
        }

        if (zero.probability > EPS) next.push({ weight: branch.weight * zero.probability, re: zero.re, im: zero.im, bits: branch.bits });
        if (one.probability > EPS) next.push({ weight: branch.weight * one.probability, re: one.re, im: one.im, bits: branch.bits });
      }

      branches = mergeBranches(next);
      continue;
    }

    const matrix = unitaryMatrix(op);
    const channels = noise && density ? noiseChannels(noise, touchedQubits(op).length) : [];

    for (const branch of branches) {
      if (op.condition && !conditionMet(op.condition, branch.bits)) continue;

      applyUnitary(branch.re, branch.im, op, n, density, matrix);

      if (channels.length) {
        for (const q of touchedQubits(op)) {
          for (const kraus of channels) applyKrausDensity(branch.re, branch.im, n, q, kraus);
        }
      }
    }
  }

  return { branches, collapsed, approximate };
}

function runTrajectories(
  n: number,
  ops: PrimitiveOp[],
  noise: NoiseModel,
  random: () => number,
  count: number,
): Omit<EngineResult, "probabilities" | "classical" | "noisy" | "mode" | "qubits"> {
  const results: Branch[] = [];
  let collapsed = false;

  for (let t = 0; t < count; t++) {
    const branch = initialBranch(n, false);

    for (const op of ops) {
      if (op.gate === "BARRIER") continue;

      if (op.gate === "M" || op.gate === "RESET") {
        collapsed = true;
        const zero = project(branch, op.qubit, n, 0, false);
        const one = project(branch, op.qubit, n, 1, false);
        const total = zero.probability + one.probability;
        const outcome: 0 | 1 = random() * total < zero.probability ? 0 : 1;
        const picked = outcome === 0 ? zero : one;

        if (op.gate === "RESET" && outcome === 1) flipQubit(picked.re, picked.im, op.qubit, n, false);

        branch.re = picked.re;
        branch.im = picked.im;

        if (op.gate === "M") {
          branch.bits[op.qubit] = random() < noise.readout ? ((1 - outcome) as 0 | 1) : outcome;
        }

        continue;
      }

      if (op.condition && !conditionMet(op.condition, branch.bits)) continue;

      applyUnitary(branch.re, branch.im, op, n, false);

      // Every unitary op, including I (an idle step), is followed by noise.
      const channels = noiseChannels(noise, touchedQubits(op).length);
      for (const q of touchedQubits(op)) {
        for (const kraus of channels) applyKrausTrajectory(branch.re, branch.im, n, q, kraus, random);
      }
    }

    branch.weight = 1 / count;
    results.push(branch);
  }

  return { branches: mergeBranches(results), collapsed, approximate: true };
}

export function simulate(
  qubits: number,
  ops: PrimitiveOp[],
  options: EngineOptions = {},
): EngineResult {
  const random = options.random ?? Math.random;
  const noise = noiseIsActive(options.noise) ? options.noise : null;
  const gateNoise =
    noise &&
    (noise.depolarizing1q > 0 || noise.depolarizing2q > 0 || noise.amplitudeDamping > 0 || noise.phaseDamping > 0);

  let mode: SimulationMode = "vector";

  if (options.forceDensity || gateNoise) {
    mode = qubits <= MAX_DENSITY_QUBITS ? "density" : "trajectory";
  }

  const core =
    mode === "trajectory"
      ? runTrajectories(qubits, ops, noise!, random, options.trajectories ?? DEFAULT_TRAJECTORIES)
      : runExactOrDensity(qubits, ops, mode === "density", noise, random);

  const dim = 1 << qubits;
  const probabilities = new Array<number>(dim).fill(0);
  const classical: Record<string, number> = {};
  let total = 0;

  for (const branch of core.branches) {
    total += branch.weight;
    const pops = populations(branch, qubits, mode === "density");
    for (let i = 0; i < dim; i++) probabilities[i] += branch.weight * pops[i];

    const key = Array.from(branch.bits).join("");
    classical[key] = (classical[key] ?? 0) + branch.weight;
  }

  if (total > 0) {
    let sum = 0;
    for (let i = 0; i < dim; i++) sum += probabilities[i];
    if (sum > 0) for (let i = 0; i < dim; i++) probabilities[i] /= sum;
    for (const key of Object.keys(classical)) classical[key] /= total;
  }

  return {
    qubits,
    mode,
    branches: core.branches,
    probabilities,
    classical,
    collapsed: core.collapsed,
    approximate: core.approximate,
    noisy: Boolean(noise),
  };
}

/* ------------------------------------------------------------------ */
/* Helpers on results                                                  */
/* ------------------------------------------------------------------ */

/** One representative pure state (a random branch, weighted). Null when mixed by noise. */
export function representativeState(
  result: EngineResult,
  random: () => number = Math.random,
): Complex[] | null {
  if (result.mode === "density" || result.mode === "trajectory") return null;

  const total = result.branches.reduce((sum, branch) => sum + branch.weight, 0);
  let draw = random() * total;
  let chosen = result.branches[result.branches.length - 1];

  for (const branch of result.branches) {
    draw -= branch.weight;
    if (draw < 0) {
      chosen = branch;
      break;
    }
  }

  return Array.from(chosen.re, (re, i) => ({ re, im: chosen.im[i] }));
}

/** Sample measurement counts, applying symmetric readout error per bit. */
export function sampleCounts(
  probabilities: number[],
  qubits: number,
  shots: number,
  readout = 0,
  random: () => number = Math.random,
): Record<string, number> {
  const cumulative: number[] = [];
  let total = 0;

  for (const p of probabilities) {
    total += Math.max(0, p);
    cumulative.push(total);
  }

  const counts: Record<string, number> = {};

  if (!(total > 0)) return counts;

  for (let shot = 0; shot < shots; shot++) {
    const draw = random() * total;
    let lo = 0;
    let hi = cumulative.length - 1;

    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (draw < cumulative[mid]) hi = mid;
      else lo = mid + 1;
    }

    let outcome = lo;

    if (readout > 0) {
      for (let q = 0; q < qubits; q++) {
        if (random() < readout) outcome ^= 1 << (qubits - 1 - q);
      }
    }

    const key = outcome.toString(2).padStart(qubits, "0");
    counts[key] = (counts[key] ?? 0) + 1;
  }

  return counts;
}

export function basisLabel(index: number, qubits: number): string {
  return index.toString(2).padStart(qubits, "0");
}
