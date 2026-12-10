/**
 * Circuit diagrams for papers and slides: standalone SVG and LaTeX
 * (quantikz). Both draw the circuit as built (blocks stay boxes).
 */

import type { CircuitDocument, CircuitGate } from "./types";
import {
  controlQubits,
  describeCondition,
  normalizeGate,
  openControlQubits,
  targetQubits,
} from "./circuit";
import { GATE_INFO, shortLabel, type PrimitiveGate } from "./gates";
import { formatParam } from "./expr";

type Theme = { background: string; wire: string; text: string; gate: string; gateText: string; accent: string };

const THEMES: Record<"light" | "dark", Theme> = {
  light: { background: "#ffffff", wire: "#1f2937", text: "#111827", gate: "#ffffff", gateText: "#111827", accent: "#111827" },
  dark: { background: "#050b14", wire: "#64748b", text: "#e2e8f0", gate: "#1e3a8a", gateText: "#ffffff", accent: "#60a5fa" },
};

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function usedColumns(doc: CircuitDocument): number[] {
  return [...new Set(doc.ops.map((op) => op.column))].sort((a, b) => a - b);
}

function gateText(op: CircuitGate, doc: CircuitDocument): { label: string; params: string } {
  if (op.gate === "BLOCK") {
    const block = doc.blocks.find((b) => b.id === op.blockId);
    return { label: `${block?.name ?? "U"}${op.inverse ? "†" : ""}`, params: "" };
  }
  return { label: shortLabel(op), params: (op.params ?? []).map(formatParam).join(", ") };
}

/** Standalone SVG image of the circuit. */
export function circuitSvg(doc: CircuitDocument, theme: "light" | "dark" = "light"): string {
  const t = THEMES[theme];
  const columns = usedColumns(doc);
  const colIndex = new Map(columns.map((c, i) => [c, i]));
  const cell = 64;
  const row = 56;
  const left = 64;
  const top = 24;
  const width = left + Math.max(1, columns.length) * cell + 32;
  const height = top + doc.qubits * row + 16;
  const cx = (column: number) => left + (colIndex.get(column) ?? 0) * cell + cell / 2;
  const cy = (q: number) => top + q * row + row / 2;
  const parts: string[] = [];

  parts.push(`<rect width="${width}" height="${height}" fill="${t.background}"/>`);

  for (let q = 0; q < doc.qubits; q++) {
    parts.push(`<text x="12" y="${cy(q) + 5}" font-family="monospace" font-size="14" fill="${t.text}">q${q}</text>`);
    parts.push(`<line x1="${left - 16}" y1="${cy(q)}" x2="${width - 16}" y2="${cy(q)}" stroke="${t.wire}" stroke-width="1.5"/>`);
  }

  for (const raw of doc.ops) {
    const op = normalizeGate(raw);
    const x = cx(op.column);
    const controls = controlQubits(op);
    const open = openControlQubits(op);
    const targets = targetQubits(op, doc.blocks);
    const all = [...controls, ...open, ...targets];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const { label, params } = gateText(op, doc);

    if (hi > lo) parts.push(`<line x1="${x}" y1="${cy(lo)}" x2="${x}" y2="${cy(hi)}" stroke="${t.accent}" stroke-width="2"/>`);
    for (const q of controls) parts.push(`<circle cx="${x}" cy="${cy(q)}" r="6" fill="${t.accent}"/>`);
    for (const q of open) parts.push(`<circle cx="${x}" cy="${cy(q)}" r="6" fill="${t.background}" stroke="${t.accent}" stroke-width="2"/>`);

    if (op.gate === "BLOCK") {
      const y0 = cy(targets[0]) - 20;
      const h = cy(targets[targets.length - 1]) - cy(targets[0]) + 40;
      parts.push(`<rect x="${x - 26}" y="${y0}" width="52" height="${h}" fill="${t.gate}" stroke="${t.accent}" stroke-width="1.5"/>`);
      parts.push(`<text x="${x}" y="${y0 + h / 2 + 5}" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="600" fill="${t.gateText}">${escapeXml(label)}</text>`);
    } else if (op.gate === "SWAP") {
      for (const q of targets) {
        parts.push(`<path d="M${x - 7},${cy(q) - 7}L${x + 7},${cy(q) + 7}M${x + 7},${cy(q) - 7}L${x - 7},${cy(q) + 7}" stroke="${t.accent}" stroke-width="2"/>`);
      }
    } else if (op.gate === "X" && controls.length + open.length > 0) {
      const y = cy(op.qubit);
      parts.push(`<circle cx="${x}" cy="${y}" r="12" fill="${t.background}" stroke="${t.accent}" stroke-width="2"/>`);
      parts.push(`<path d="M${x - 12},${y}L${x + 12},${y}M${x},${y - 12}L${x},${y + 12}" stroke="${t.accent}" stroke-width="2"/>`);
    } else if (op.gate === "M") {
      const y = cy(op.qubit);
      parts.push(`<rect x="${x - 20}" y="${y - 20}" width="40" height="40" fill="${t.gate}" stroke="${t.accent}" stroke-width="1.5"/>`);
      parts.push(`<path d="M${x - 12},${y + 8} A12,12 0 0 1 ${x + 12},${y + 8}" fill="none" stroke="${t.gateText}" stroke-width="1.5"/>`);
      parts.push(`<line x1="${x}" y1="${y + 8}" x2="${x + 8}" y2="${y - 8}" stroke="${t.gateText}" stroke-width="1.5"/>`);
      if (op.basis) parts.push(`<text x="${x + 14}" y="${y - 12}" font-family="sans-serif" font-size="10" fill="${t.gateText}">${op.basis}</text>`);
    } else if (op.gate === "BARRIER") {
      parts.push(`<line x1="${x}" y1="${cy(op.qubit) - row / 2}" x2="${x}" y2="${cy(op.qubit) + row / 2}" stroke="${t.wire}" stroke-dasharray="4 4" stroke-width="2"/>`);
    } else {
      const twoBox = GATE_INFO[op.gate as PrimitiveGate]?.targets === 2;
      const boxes = twoBox ? targets : [op.qubit];
      boxes.forEach((q, index) => {
        const y = cy(q);
        parts.push(`<rect x="${x - 24}" y="${y - 20}" width="48" height="40" fill="${t.gate}" stroke="${t.accent}" stroke-width="1.5"/>`);
        parts.push(`<text x="${x}" y="${y + (params && index === 0 ? 0 : 5)}" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="${t.gateText}">${escapeXml(label)}</text>`);
        if (params && index === 0) {
          parts.push(`<text x="${x}" y="${y + 13}" text-anchor="middle" font-family="monospace" font-size="9" fill="${t.gateText}">${escapeXml(params.length > 12 ? `${params.slice(0, 11)}…` : params)}</text>`);
        }
      });
    }

    if (op.condition) {
      parts.push(`<text x="${x}" y="${cy(hi) + 32}" text-anchor="middle" font-family="monospace" font-size="10" fill="${t.text}">${escapeXml(describeCondition(op.condition))}</text>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join("")}</svg>`;
}

/* ------------------------------------------------------------------ */
/* LaTeX (quantikz)                                                    */
/* ------------------------------------------------------------------ */

const LATEX_LABEL: Record<string, string> = {
  SDG: "S^\\dagger", TDG: "T^\\dagger", SX: "\\sqrt{X}", SXDG: "\\sqrt{X}^\\dagger",
  RX: "R_X", RY: "R_Y", RZ: "R_Z", RXX: "R_{XX}", RYY: "R_{YY}", RZZ: "R_{ZZ}",
  ISWAP: "i\\mathrm{SWAP}", ECR: "\\mathrm{ECR}", GPHASE: "e^{i\\theta}", MATRIX: "U", MATRIX2: "U", RESET: "\\ket{0}",
};

function latexParam(param: string): string {
  return param.replace(/π/g, "\\pi").replace(/\bpi\b/g, "\\pi").replace(/\btheta\b/g, "\\theta").replace(/\bgamma\b/g, "\\gamma").replace(/\bbeta\b/g, "\\beta").replace(/\bphi\b/g, "\\phi").replace(/\blambda\b/g, "\\lambda").replace(/\*/g, "");
}

/** LaTeX source for the quantikz package. */
export function circuitQuantikz(doc: CircuitDocument): string {
  const columns = usedColumns(doc);
  const grid: string[][] = Array.from({ length: doc.qubits }, () => columns.map(() => "\\qw"));

  columns.forEach((column, c) => {
    for (const raw of doc.ops.filter((op) => op.column === column)) {
      const op = normalizeGate(raw);
      const controls = controlQubits(op);
      const open = openControlQubits(op);
      const targets = targetQubits(op, doc.blocks);
      const anchor = targets[0];
      const params = (op.params ?? []).map((p) => latexParam(formatParam(p))).join(", ");
      const base = op.gate === "BLOCK"
        ? `${doc.blocks.find((b) => b.id === op.blockId)?.name ?? "U"}${op.inverse ? "^\\dagger" : ""}`
        : LATEX_LABEL[op.gate] ?? op.gate;
      const label = params ? `${base}(${params})` : base;
      const cond = op.condition ? `\\,[${describeCondition(op.condition).replace(/_/g, "\\_")}]` : "";

      for (const q of controls) grid[q][c] = `\\ctrl{${anchor - q}}`;
      for (const q of open) grid[q][c] = `\\octrl{${anchor - q}}`;

      if (op.gate === "BLOCK") {
        const span = targets.length;
        grid[anchor][c] = `\\gate[${span}]{${label}}`;
        for (const q of targets.slice(1)) grid[q][c] = "";
      } else if (op.gate === "SWAP") {
        const [a, b] = targets;
        grid[a][c] = `\\swap{${b - a}}`;
        grid[b][c] = "\\targX{}";
      } else if (op.gate === "X" && controls.length + open.length > 0) {
        grid[anchor][c] = "\\targ{}";
      } else if (op.gate === "M") {
        grid[anchor][c] = op.basis ? `\\meter{${op.basis}}` : "\\meter{}";
      } else if (op.gate === "BARRIER") {
        grid[anchor][c] = "\\qw \\slice{}";
      } else if (GATE_INFO[op.gate as PrimitiveGate]?.targets === 2) {
        const [a, b] = targets;
        if (Math.abs(a - b) === 1) {
          const top = Math.min(a, b);
          grid[top][c] = `\\gate[2]{${label}}`;
          grid[top + 1][c] = "";
        } else {
          grid[a][c] = `\\gate{${label}} \\vqw{${b - a}}`;
          grid[b][c] = `\\gate{${base}}`;
        }
      } else {
        grid[anchor][c] = `\\gate{${label}${cond}}`;
      }
    }
  });

  const rows = grid.map((cells, q) => `\\lstick{$q_{${q}}$} & ${cells.join(" & ")} & \\qw`);

  return [
    "% Requires \\usepackage{quantikz} (tikz library).",
    "\\begin{quantikz}",
    rows.join(" \\\\\n"),
    "\\end{quantikz}",
  ].join("\n");
}
