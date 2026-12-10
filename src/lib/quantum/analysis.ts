/**
 * Quantities derived from a simulation: reduced states, Bloch vectors,
 * entanglement, Pauli observables, unitaries and distances.
 */

import type { Complex, PrimitiveOp } from "./types";
import type { EngineResult } from "./engine";
import { simulate } from "./engine";

export type BlochVector = { x: number; y: number; z: number };

export type QubitReport = {
  qubit: number;
  bloch: BlochVector;
  /** |r|: 1 for a pure single-qubit state, < 1 when entangled or noisy. */
  length: number;
  /** Tr(ρ_q²) of the reduced state, in [0.5, 1]. */
  purity: number;
  /** von Neumann entropy of the reduced state in bits, in [0, 1]. */
  entropy: number;
  probabilityOne: number;
};

type Reduced = { r00: number; r11: number; r01re: number; r01im: number };

function reducedQubit(result: EngineResult, q: number): Reduced {
  const n = result.qubits;
  const dim = 1 << n;
  const mask = 1 << (n - 1 - q);
  let r00 = 0;
  let r11 = 0;
  let r01re = 0;
  let r01im = 0;
  const density = result.mode === "density";

  for (const branch of result.branches) {
    const w = branch.weight;

    for (let i = 0; i < dim; i++) {
      if (i & mask) continue;
      const j = i | mask;

      if (density) {
        // ρ_q = Σ_rest ⟨a rest|ρ|b rest⟩
        r00 += w * branch.re[i * dim + i];
        r11 += w * branch.re[j * dim + j];
        r01re += w * branch.re[i * dim + j];
        r01im += w * branch.im[i * dim + j];
      } else {
        const ar = branch.re[i], ai = branch.im[i];
        const br = branch.re[j], bi = branch.im[j];
        r00 += w * (ar * ar + ai * ai);
        r11 += w * (br * br + bi * bi);
        // ψ_a · conj(ψ_b)
        r01re += w * (ar * br + ai * bi);
        r01im += w * (ai * br - ar * bi);
      }
    }
  }

  const total = r00 + r11 || 1;
  return { r00: r00 / total, r11: r11 / total, r01re: r01re / total, r01im: r01im / total };
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

export function qubitReport(result: EngineResult, q: number): QubitReport {
  const { r00, r11, r01re, r01im } = reducedQubit(result, q);

  // ρ = (I + xX + yY + zZ)/2 → x = 2 Re ρ01, y = −2 Im ρ01, z = ρ00 − ρ11
  const bloch = {
    x: clamp(2 * r01re),
    y: clamp(-2 * r01im),
    z: clamp(r00 - r11),
  };

  const length = Math.min(1, Math.hypot(bloch.x, bloch.y, bloch.z));
  const purity = (1 + length * length) / 2;
  const lp = (1 + length) / 2;
  const lm = (1 - length) / 2;
  const h = (p: number) => (p > 1e-12 ? -p * Math.log2(p) : 0);

  return {
    qubit: q,
    bloch,
    length,
    purity,
    entropy: Math.max(0, h(lp) + h(lm)),
    probabilityOne: r11,
  };
}

export function allQubitReports(result: EngineResult): QubitReport[] {
  return Array.from({ length: result.qubits }, (_, q) => qubitReport(result, q));
}

/** Tr(ρ²) of the whole register. */
export function statePurity(result: EngineResult): number {
  const n = result.qubits;
  const dim = 1 << n;

  if (result.mode === "density") {
    let purity = 0;
    for (const branch of result.branches) {
      for (let i = 0; i < branch.re.length; i++) {
        // Tr(ρ²) = Σ |ρ_ij|² for Hermitian ρ (single branch in density mode
        // unless mid-circuit measurements split it; then cross terms vanish
        // only approximately, so combine per branch pairs below).
        purity += branch.weight * branch.weight * (branch.re[i] ** 2 + branch.im[i] ** 2);
      }
    }

    if (result.branches.length > 1) {
      for (let a = 0; a < result.branches.length; a++) {
        for (let b = a + 1; b < result.branches.length; b++) {
          const A = result.branches[a];
          const B = result.branches[b];
          let cross = 0;
          for (let i = 0; i < A.re.length; i++) cross += A.re[i] * B.re[i] + A.im[i] * B.im[i];
          purity += 2 * A.weight * B.weight * cross;
        }
      }
    }

    return Math.min(1, purity);
  }

  // Mixture of pure branches: Σ w_a w_b |⟨ψ_a|ψ_b⟩|²
  let purity = 0;
  const list = result.branches;

  for (let a = 0; a < list.length; a++) {
    for (let b = 0; b < list.length; b++) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < dim; i++) {
        re += list[a].re[i] * list[b].re[i] + list[a].im[i] * list[b].im[i];
        im += list[a].re[i] * list[b].im[i] - list[a].im[i] * list[b].re[i];
      }
      purity += list[a].weight * list[b].weight * (re * re + im * im);
    }
  }

  return Math.min(1, purity);
}

/* ------------------------------------------------------------------ */
/* Pauli observables                                                   */
/* ------------------------------------------------------------------ */

export type PauliTerm = { coefficient: number; paulis: Array<{ qubit: number; op: "X" | "Y" | "Z" }> };

/**
 * Parse "0.5 Z0 Z1 - 1.2 X0 + Y2" (also "Z0*Z1", "ZZI" strings, "I").
 * Returns terms or throws with a readable message.
 */
export function parseObservable(source: string, qubits: number): PauliTerm[] {
  const text = source.replace(/\s+/g, " ").trim();

  if (!text) throw new Error("Enter an observable, e.g. Z0 Z1 + 0.5 X0.");

  const terms: PauliTerm[] = [];
  const pieces = text.replace(/-/g, "+-").split("+").map((p) => p.trim()).filter(Boolean);

  for (const piece of pieces) {
    let coefficient = 1;
    let rest = piece;

    const sign = rest.startsWith("-") ? -1 : 1;
    rest = rest.replace(/^-\s*/, "");

    const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*\*?\s*/i.exec(rest);
    if (number) {
      coefficient = Number(number[1] + (number[2] ?? ""));
      rest = rest.slice(number[0].length);
    }

    coefficient *= sign;
    const paulis: PauliTerm["paulis"] = [];
    rest = rest.replace(/\*/g, " ").trim();

    if (rest === "" || rest === "I") {
      terms.push({ coefficient, paulis });
      continue;
    }

    // Dense form: "ZZI" (qubit 0 first)
    if (/^[IXYZ]+$/.test(rest) && rest.length === qubits && !/\d/.test(rest)) {
      [...rest].forEach((ch, q) => {
        if (ch !== "I") paulis.push({ qubit: q, op: ch as "X" | "Y" | "Z" });
      });
      terms.push({ coefficient, paulis });
      continue;
    }

    for (const token of rest.split(" ").filter(Boolean)) {
      const match = /^([XYZI])_?(\d+)$/i.exec(token);
      if (!match) throw new Error(`Can't read "${token}". Use terms like X0, Z1, Y2.`);
      const q = Number(match[2]);
      if (q >= qubits) throw new Error(`${token} refers to qubit ${q}, but the circuit has ${qubits}.`);
      const op = match[1].toUpperCase();
      if (op === "I") continue;
      if (paulis.some((p) => p.qubit === q)) throw new Error(`Qubit ${q} appears twice in one term.`);
      paulis.push({ qubit: q, op: op as "X" | "Y" | "Z" });
    }

    terms.push({ coefficient, paulis });
  }

  return terms;
}

/** ⟨P⟩ for one Pauli string on a pure state (re, im). */
function pauliOnVector(re: Float64Array, im: Float64Array, n: number, term: PauliTerm): number {
  let xMask = 0;
  let zMask = 0;
  let yCount = 0;

  for (const { qubit, op } of term.paulis) {
    const bit = 1 << (n - 1 - qubit);
    if (op === "X" || op === "Y") xMask |= bit;
    if (op === "Z" || op === "Y") zMask |= bit;
    if (op === "Y") yCount++;
  }

  // P|i⟩ = i^{yCount} (−1)^{popcount(i & zMask)} |i ^ xMask⟩  (Y = iXZ)
  let sumRe = 0;
  let sumIm = 0;

  for (let i = 0; i < re.length; i++) {
    const j = i ^ xMask;
    let parity = 0;
    let v = i & zMask;
    while (v) {
      parity ^= 1;
      v &= v - 1;
    }
    const s = parity ? -1 : 1;
    // conj(ψ_j) · s · ψ_i
    const pr = s * re[i];
    const pi = s * im[i];
    sumRe += re[j] * pr + im[j] * pi;
    sumIm += re[j] * pi - im[j] * pr;
  }

  // multiply by i^{yCount}
  const phase = yCount % 4;
  if (phase === 0) return sumRe;
  if (phase === 1) return -sumIm;
  if (phase === 2) return -sumRe;
  return sumIm;
}

function pauliOnDensity(re: Float64Array, n: number, im: Float64Array, term: PauliTerm): number {
  // Tr(ρP) = Σ_i ⟨i|ρ P|i⟩ = Σ_i ρ[i][j] · P[j][i] where P|i⟩ = c_i |j⟩
  let xMask = 0;
  let zMask = 0;
  let yCount = 0;

  for (const { qubit, op } of term.paulis) {
    const bit = 1 << (n - 1 - qubit);
    if (op === "X" || op === "Y") xMask |= bit;
    if (op === "Z" || op === "Y") zMask |= bit;
    if (op === "Y") yCount++;
  }

  const dim = 1 << n;
  let sumRe = 0;
  let sumIm = 0;

  for (let i = 0; i < dim; i++) {
    const j = i ^ xMask;
    let parity = 0;
    let v = i & zMask;
    while (v) {
      parity ^= 1;
      v &= v - 1;
    }
    const s = parity ? -1 : 1;
    // P[j][i] = s · i^{y};  Tr = Σ ρ[i][j] P[j][i]
    sumRe += s * re[i * dim + j];
    sumIm += s * im[i * dim + j];
  }

  const phase = yCount % 4;
  if (phase === 0) return sumRe;
  if (phase === 1) return -sumIm;
  if (phase === 2) return -sumRe;
  return sumIm;
}

export function expectation(result: EngineResult, terms: PauliTerm[]): number {
  const n = result.qubits;
  let total = 0;
  let weight = 0;

  for (const branch of result.branches) {
    let value = 0;

    for (const term of terms) {
      value +=
        term.coefficient *
        (result.mode === "density"
          ? pauliOnDensity(branch.re, n, branch.im, term)
          : pauliOnVector(branch.re, branch.im, n, term));
    }

    total += branch.weight * value;
    weight += branch.weight;
  }

  return weight > 0 ? total / weight : 0;
}

/* ------------------------------------------------------------------ */
/* Unitary of a circuit                                                */
/* ------------------------------------------------------------------ */

export const MAX_UNITARY_QUBITS = 6;

/** Full 2^n × 2^n unitary (column k = circuit applied to |k⟩). Null if not unitary. */
export function circuitUnitary(qubits: number, flat: PrimitiveOp[]): Complex[][] | null {
  if (qubits > MAX_UNITARY_QUBITS) return null;
  if (flat.some((op) => op.gate === "M" || op.gate === "RESET" || op.condition)) return null;

  const dim = 1 << qubits;
  const columns: Complex[][] = [];

  for (let k = 0; k < dim; k++) {
    const prep: PrimitiveOp[] = [];
    for (let q = 0; q < qubits; q++) {
      if (k & (1 << (qubits - 1 - q))) prep.push({ id: `prep${q}`, gate: "X", qubit: q, column: -1 });
    }

    const result = simulate(qubits, [...prep, ...flat]);
    const branch = result.branches[0];
    columns.push(Array.from(branch.re, (re, i) => ({ re, im: branch.im[i] })));
  }

  // matrix[row][col]
  return Array.from({ length: dim }, (_, row) => columns.map((column) => column[row]));
}

/** |⟨a|b⟩|² — insensitive to global phase. */
export function stateFidelity(a: Complex[], b: Complex[]): number {
  let re = 0;
  let im = 0;
  let na = 0;
  let nb = 0;

  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    re += a[i].re * b[i].re + a[i].im * b[i].im;
    im += a[i].re * b[i].im - a[i].im * b[i].re;
    na += a[i].re ** 2 + a[i].im ** 2;
    nb += b[i].re ** 2 + b[i].im ** 2;
  }

  return na > 0 && nb > 0 ? (re * re + im * im) / (na * nb) : 0;
}

/** Fidelity of a (possibly mixed) result with a pure target state. */
export function resultFidelity(result: EngineResult, target: Complex[]): number {
  const n = result.qubits;
  const dim = 1 << n;
  let total = 0;
  let weight = 0;

  for (const branch of result.branches) {
    let value = 0;

    if (result.mode === "density") {
      // ⟨t|ρ|t⟩
      for (let r = 0; r < dim; r++) {
        for (let c = 0; c < dim; c++) {
          const rr = branch.re[r * dim + c];
          const ri = branch.im[r * dim + c];
          // conj(t_r) ρ_rc t_c
          const ar = target[r].re, ai = -target[r].im;
          const br = target[c].re, bi = target[c].im;
          const pr = rr * br - ri * bi;
          const pi = rr * bi + ri * br;
          value += ar * pr - ai * pi;
        }
      }
    } else {
      value = stateFidelity(
        Array.from(branch.re, (re, i) => ({ re, im: branch.im[i] })),
        target,
      );
    }

    total += branch.weight * value;
    weight += branch.weight;
  }

  return weight > 0 ? Math.max(0, Math.min(1, total / weight)) : 0;
}

/** Process fidelity |Tr(U†V)|²/d² — 1 iff equal up to global phase. */
export function unitaryFidelity(a: Complex[][], b: Complex[][]): number {
  const dim = a.length;
  if (dim !== b.length) return 0;
  let re = 0;
  let im = 0;

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      // conj(a_rc) b_rc
      re += a[r][c].re * b[r][c].re + a[r][c].im * b[r][c].im;
      im += a[r][c].re * b[r][c].im - a[r][c].im * b[r][c].re;
    }
  }

  return (re * re + im * im) / (dim * dim);
}

/** Total variation distance between two distributions over the same outcomes. */
export function totalVariation(p: number[], q: number[]): number {
  let sum = 0;
  for (let i = 0; i < Math.max(p.length, q.length); i++) sum += Math.abs((p[i] ?? 0) - (q[i] ?? 0));
  return sum / 2;
}

/** Hellinger fidelity (Σ √(p q))², as reported by Qiskit. */
export function hellingerFidelity(p: number[], q: number[]): number {
  let sum = 0;
  for (let i = 0; i < Math.max(p.length, q.length); i++) sum += Math.sqrt(Math.max(0, p[i] ?? 0) * Math.max(0, q[i] ?? 0));
  return sum * sum;
}

export function countsToDistribution(counts: Record<string, number>, qubits: number): number[] {
  const out = new Array<number>(1 << qubits).fill(0);
  let total = 0;
  for (const [key, value] of Object.entries(counts)) {
    const index = parseInt(key, 2);
    if (Number.isInteger(index) && index < out.length) {
      out[index] += value;
      total += value;
    }
  }
  return total > 0 ? out.map((value) => value / total) : out;
}

/* ------------------------------------------------------------------ */
/* Exact spectrum of a Pauli observable (small systems)                */
/* ------------------------------------------------------------------ */

export const MAX_EXACT_QUBITS = 6;

/** Dense matrix of Σ c·P as interleaved [re, im] rows. */
function observableMatrix(terms: PauliTerm[], n: number): { re: Float64Array; im: Float64Array; dim: number } {
  const dim = 1 << n;
  const re = new Float64Array(dim * dim);
  const im = new Float64Array(dim * dim);

  for (const term of terms) {
    let xMask = 0;
    let zMask = 0;
    let yCount = 0;
    for (const { qubit, op } of term.paulis) {
      const bit = 1 << (n - 1 - qubit);
      if (op === "X" || op === "Y") xMask |= bit;
      if (op === "Z" || op === "Y") zMask |= bit;
      if (op === "Y") yCount++;
    }
    const phase = yCount % 4;
    for (let i = 0; i < dim; i++) {
      const j = i ^ xMask;
      let parity = 0;
      let v = i & zMask;
      while (v) {
        parity ^= 1;
        v &= v - 1;
      }
      const s = (parity ? -1 : 1) * term.coefficient;
      // P|i⟩ = s·i^y |j⟩  → matrix element [j][i]
      const [pr, pi] = phase === 0 ? [s, 0] : phase === 1 ? [0, s] : phase === 2 ? [-s, 0] : [0, -s];
      re[j * dim + i] += pr;
      im[j * dim + i] += pi;
    }
  }

  return { re, im, dim };
}

/**
 * Eigenvalues of a Hermitian Pauli sum via cyclic Jacobi on the real
 * embedding [[A, −B], [B, A]] (each eigenvalue appears twice).
 */
export function observableSpectrum(terms: PauliTerm[], n: number): number[] | null {
  if (n > MAX_EXACT_QUBITS) return null;
  const { re, im, dim } = observableMatrix(terms, n);
  return hermitianEigenvalues(re, im, dim);
}

/**
 * Eigenvalues (ascending) of a Hermitian matrix, via cyclic Jacobi on the
 * real embedding [[A, −B], [B, A]] (each eigenvalue appears twice).
 */
export function hermitianEigenvalues(re: ArrayLike<number>, im: ArrayLike<number>, dim: number): number[] {
  const size = 2 * dim;
  const a = new Float64Array(size * size);

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      const A = re[r * dim + c];
      const B = im[r * dim + c];
      a[r * size + c] = A;
      a[r * size + c + dim] = -B;
      a[(r + dim) * size + c] = B;
      a[(r + dim) * size + c + dim] = A;
    }
  }

  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < size; p++) for (let q = p + 1; q < size; q++) off += a[p * size + q] ** 2;
    if (off < 1e-22) break;

    for (let p = 0; p < size; p++) {
      for (let q = p + 1; q < size; q++) {
        const apq = a[p * size + q];
        if (Math.abs(apq) < 1e-15) continue;
        const theta = (a[q * size + q] - a[p * size + p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < size; k++) {
          const akp = a[k * size + p];
          const akq = a[k * size + q];
          a[k * size + p] = c * akp - s * akq;
          a[k * size + q] = s * akp + c * akq;
        }
        for (let k = 0; k < size; k++) {
          const apk = a[p * size + k];
          const aqk = a[q * size + k];
          a[p * size + k] = c * apk - s * aqk;
          a[q * size + k] = s * apk + c * aqk;
        }
      }
    }
  }

  const values = Array.from({ length: size }, (_, i) => a[i * size + i]).sort((x, y) => x - y);
  return values.filter((_, index) => index % 2 === 0);
}

/* ------------------------------------------------------------------ */
/* Reduced and full density matrices                                   */
/* ------------------------------------------------------------------ */

export type DensityMatrix = { re: Float64Array; im: Float64Array; dim: number; qubits: number[] };

export const MAX_DENSITY_VIEW_QUBITS = 6;

/** ρ of the listed qubits (in that order, first = most significant), tracing out the rest. */
export function reducedDensity(result: EngineResult, keep: number[]): DensityMatrix {
  const n = result.qubits;
  const k = keep.length;
  const dim = 1 << k;
  const rest = Array.from({ length: n }, (_, q) => q).filter((q) => !keep.includes(q));
  const re = new Float64Array(dim * dim);
  const im = new Float64Array(dim * dim);
  const full = 1 << n;

  const index = (a: number, r: number) => {
    let i = 0;
    keep.forEach((q, j) => {
      if ((a >> (k - 1 - j)) & 1) i |= 1 << (n - 1 - q);
    });
    rest.forEach((q, j) => {
      if ((r >> (rest.length - 1 - j)) & 1) i |= 1 << (n - 1 - q);
    });
    return i;
  };

  let total = 0;
  for (const branch of result.branches) total += branch.weight;

  for (const branch of result.branches) {
    const w = branch.weight / (total || 1);
    for (let r = 0; r < 1 << rest.length; r++) {
      for (let a = 0; a < dim; a++) {
        const ia = index(a, r);
        for (let b = 0; b < dim; b++) {
          const ib = index(b, r);
          if (result.mode === "density") {
            re[a * dim + b] += w * branch.re[ia * full + ib];
            im[a * dim + b] += w * branch.im[ia * full + ib];
          } else {
            // ψ_a · conj(ψ_b)
            const ar = branch.re[ia], ai = branch.im[ia];
            const br = branch.re[ib], bi = branch.im[ib];
            re[a * dim + b] += w * (ar * br + ai * bi);
            im[a * dim + b] += w * (ai * br - ar * bi);
          }
        }
      }
    }
  }

  return { re, im, dim, qubits: keep };
}

export function densityMatrix(result: EngineResult): DensityMatrix | null {
  if (result.qubits > MAX_DENSITY_VIEW_QUBITS) return null;
  return reducedDensity(result, Array.from({ length: result.qubits }, (_, q) => q));
}

/** von Neumann entropy (bits) from eigenvalues. */
function entropyOf(values: number[]): number {
  return values.reduce((sum, v) => (v > 1e-12 ? sum - v * Math.log2(v) : sum), 0);
}

/* ------------------------------------------------------------------ */
/* Two-qubit entanglement                                              */
/* ------------------------------------------------------------------ */

type C = [number, number];
const cmul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cadd = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const csub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const cdiv = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};

function matmul4(A: C[], B: C[]): C[] {
  const out: C[] = Array.from({ length: 16 }, () => [0, 0] as C);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    let sum: C = [0, 0];
    for (let k = 0; k < 4; k++) sum = cadd(sum, cmul(A[r * 4 + k], B[k * 4 + c]));
    out[r * 4 + c] = sum;
  }
  return out;
}

/** Roots of a monic polynomial (coefficients highest first, excluding the leading 1) by Durand–Kerner. */
function polynomialRoots(coefficients: C[]): C[] {
  const n = coefficients.length;
  const evaluate = (z: C): C => coefficients.reduce<C>((acc, c) => cadd(cmul(acc, z), c), [1, 0]);
  let roots: C[] = Array.from({ length: n }, (_, k) => {
    const angle = (2 * Math.PI * k) / n + 0.4;
    return [0.9 * Math.cos(angle), 0.9 * Math.sin(angle)] as C;
  });
  for (let iteration = 0; iteration < 500; iteration++) {
    let moved = 0;
    roots = roots.map((z, i) => {
      let denominator: C = [1, 0];
      roots.forEach((w, j) => {
        if (i !== j) denominator = cmul(denominator, csub(z, w));
      });
      const step = cdiv(evaluate(z), denominator);
      moved = Math.max(moved, Math.hypot(step[0], step[1]));
      return csub(z, step);
    });
    if (moved < 1e-14) break;
  }
  return roots;
}

/** Wootters concurrence of a 2-qubit density matrix (0 = separable, 1 = maximally entangled). */
export function concurrence(rho: DensityMatrix): number {
  const R: C[] = Array.from({ length: 16 }, (_, i) => [rho.re[i], rho.im[i]] as C);
  // ρ̃ = (Y⊗Y) ρ* (Y⊗Y); Y⊗Y is the real anti-diagonal [-1, 1, 1, -1].
  const yy = [-1, 1, 1, -1];
  const tilde: C[] = Array.from({ length: 16 }, (_, i) => {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const [re, im] = R[(3 - r) * 4 + (3 - c)];
    const sign = yy[r] * yy[c];
    return [sign * re, -sign * im] as C;
  });
  const M = matmul4(R, tilde);

  // Faddeev–LeVerrier: characteristic polynomial coefficients.
  const n = 4;
  const coefficients: C[] = [];
  let Mk: C[] = Array.from({ length: 16 }, () => [0, 0] as C);
  let previous: C = [1, 0];
  for (let k = 1; k <= n; k++) {
    // Mk = M (M_{k-1} + c_{k-1} I)
    const inner = Mk.map((v, i) => (i % 5 === 0 ? cadd(v, previous) : v));
    Mk = matmul4(M, inner);
    let trace: C = [0, 0];
    for (let i = 0; i < 4; i++) trace = cadd(trace, Mk[i * 5]);
    previous = [-trace[0] / k, -trace[1] / k];
    coefficients.push(previous);
  }

  const lambdas = polynomialRoots(coefficients)
    .map(([re]) => Math.sqrt(Math.max(0, re)))
    .sort((a, b) => b - a);

  return Math.max(0, lambdas[0] - lambdas[1] - lambdas[2] - lambdas[3]);
}

export type PairEntanglement = { a: number; b: number; concurrence: number; mutualInformation: number };

/** Concurrence and mutual information I(a:b) = S(a) + S(b) − S(ab) for every pair of qubits. */
export function pairEntanglement(result: EngineResult): PairEntanglement[] {
  const n = result.qubits;
  const single = Array.from({ length: n }, (_, q) => {
    const rho = reducedDensity(result, [q]);
    return entropyOf(hermitianEigenvalues(rho.re, rho.im, 2));
  });

  const pairs: PairEntanglement[] = [];
  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const rho = reducedDensity(result, [a, b]);
      const joint = entropyOf(hermitianEigenvalues(rho.re, rho.im, 4));
      pairs.push({
        a,
        b,
        concurrence: concurrence(rho),
        mutualInformation: Math.max(0, single[a] + single[b] - joint),
      });
    }
  }
  return pairs;
}

/* ------------------------------------------------------------------ */
/* Q-sphere                                                            */
/* ------------------------------------------------------------------ */

export type QSpherePoint = { index: number; label: string; probability: number; phase: number; x: number; y: number; z: number };

/** Basis states on a sphere: latitude = Hamming weight, size = probability, colour = phase. */
export function qspherePoints(amplitudes: Array<{ re: number; im: number }>, n: number): QSpherePoint[] {
  const byWeight = new Map<number, number[]>();
  amplitudes.forEach((_, index) => {
    let w = 0;
    for (let v = index; v; v &= v - 1) w++;
    const list = byWeight.get(w) ?? [];
    list.push(index);
    byWeight.set(w, list);
  });

  const points: QSpherePoint[] = [];
  byWeight.forEach((indices, weight) => {
    const polar = n === 0 ? 0 : (Math.PI * weight) / n;
    indices.forEach((index, j) => {
      const azimuth = (2 * Math.PI * j) / indices.length;
      const { re, im } = amplitudes[index];
      points.push({
        index,
        label: index.toString(2).padStart(n, "0"),
        probability: re * re + im * im,
        phase: Math.atan2(im, re),
        x: Math.sin(polar) * Math.cos(azimuth),
        y: Math.sin(polar) * Math.sin(azimuth),
        z: Math.cos(polar),
      });
    });
  });
  return points;
}
