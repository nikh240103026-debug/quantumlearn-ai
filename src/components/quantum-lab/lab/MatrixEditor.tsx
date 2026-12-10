"use client";

import { useEffect, useMemo, useState } from "react";

import type { MatrixEntries } from "@/lib/quantum/types";
import { unitarityError } from "@/lib/quantum/gates";
import { evaluateExpression } from "@/lib/quantum/expr";
import { circuitUnitary } from "@/lib/quantum/analysis";

/* ------------------------------------------------------------------ */
/* Text ⇄ complex numbers                                              */
/* ------------------------------------------------------------------ */

/** Split on top-level + and − (not inside parentheses, not a leading sign). */
function splitTerms(text: string): string[] {
  const terms: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    const prev = text.slice(0, i).trimEnd().slice(-1);
    if ((ch === "+" || ch === "-") && depth === 0 && current.trim() && !/[eE*/^(]$/.test(prev)) {
      terms.push(current);
      current = ch === "-" ? "-" : "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) terms.push(current);
  return terms;
}

/** Parse "1/sqrt(2)", "-i/sqrt(2)", "0.5+0.5i", "exp(i*pi/4)", "e^(i pi/2)". */
export function parseComplex(raw: string): [number, number] {
  const text = raw.trim().replace(/\s+/g, "").replace(/π/g, "pi").replace(/−/g, "-");
  if (!text) throw new Error("Empty entry");

  const polar = /^(-?)(?:(.+?)\*)?(?:exp|e\^)\(i\*?(.+)\)$/.exec(text);
  if (polar) {
    const magnitude = polar[2] ? evaluateExpression(polar[2]) : 1;
    const angle = evaluateExpression(polar[3]);
    const sign = polar[1] ? -1 : 1;
    return [sign * magnitude * Math.cos(angle), sign * magnitude * Math.sin(angle)];
  }

  let re = 0;
  let im = 0;
  for (const term of splitTerms(text)) {
    const coefficient = imaginaryCoefficient(term);
    if (coefficient === null) re += evaluateExpression(term);
    else im += evaluateExpression(coefficient);
  }
  return [re, im];
}

/** "0.5i" → "0.5", "-i/sqrt(2)" → "-1/sqrt(2)", "2*i" → "2"; null if the term has no i. */
function imaginaryCoefficient(term: string): string | null {
  const hit = [...term.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)].find((match) => match[0] === "i");
  if (!hit || hit.index === undefined) return null;
  let left = term.slice(0, hit.index);
  let right = term.slice(hit.index + 1);
  if (left.endsWith("*")) left = left.slice(0, -1);
  else if (right.startsWith("*")) right = right.slice(1);
  let coefficient = left + right;
  if (/^[+-]?$/.test(coefficient)) coefficient += "1";
  else if (/^[+-]?\//.test(coefficient)) coefficient = coefficient.replace(/^([+-]?)\//, "$11/");
  return coefficient;
}

function formatNumber(value: number): string {
  if (Math.abs(value) < 1e-12) return "0";
  const known: Array<[number, string]> = [
    [Math.SQRT1_2, "1/sqrt(2)"],
    [0.5, "0.5"],
    [1, "1"],
  ];
  for (const [v, label] of known) {
    if (Math.abs(Math.abs(value) - v) < 1e-12) return `${value < 0 ? "-" : ""}${label}`;
  }
  return String(Number(value.toPrecision(8)));
}

export function formatComplexEntry([re, im]: [number, number]): string {
  if (Math.abs(im) < 1e-12) return formatNumber(re);
  const imag = Math.abs(im - 1) < 1e-12 ? "i" : Math.abs(im + 1) < 1e-12 ? "-i" : `${formatNumber(im)}i`;
  if (Math.abs(re) < 1e-12) return imag;
  return `${formatNumber(re)}${im < 0 ? "" : "+"}${imag}`;
}

export function matrixToText(entries: MatrixEntries): string {
  const n = Math.round(Math.sqrt(entries.length));
  return Array.from({ length: n }, (_, r) => entries.slice(r * n, r * n + n).map(formatComplexEntry).join(", ")).join("\n");
}

export function textToMatrix(text: string, size: 2 | 4): MatrixEntries {
  const rows = text
    .split(/\n|;/)
    .map((row) => row.trim())
    .filter(Boolean);
  if (rows.length !== size) throw new Error(`Enter ${size} rows (one per line).`);
  const entries: MatrixEntries = [];
  rows.forEach((row, r) => {
    const cells = row.split(",").map((cell) => cell.trim());
    if (cells.length !== size) throw new Error(`Row ${r + 1} needs ${size} entries separated by commas.`);
    cells.forEach((cell, c) => {
      try {
        entries.push(parseComplex(cell));
      } catch (error) {
        throw new Error(`Row ${r + 1}, entry ${c + 1}: ${error instanceof Error ? error.message : "can't read it"}`);
      }
    });
  });
  return entries;
}

/* ------------------------------------------------------------------ */
/* Presets                                                             */
/* ------------------------------------------------------------------ */

function randomUnitary(size: 2 | 4): MatrixEntries {
  const angle = () => (Math.random() * 2 - 1) * Math.PI;
  const n = size === 2 ? 1 : 2;
  const ops = [];
  for (let layer = 0; layer < (n === 1 ? 1 : 3); layer++) {
    for (let q = 0; q < n; q++) ops.push({ id: `u${layer}${q}`, gate: "U" as const, qubit: q, column: ops.length, params: [angle(), angle(), angle()] });
    if (n === 2) ops.push({ id: `c${layer}`, gate: "X" as const, qubit: 1, column: ops.length, controls: [0] });
  }
  const U = circuitUnitary(n, ops)!;
  return U.flatMap((row) => row.map((v) => [v.re, v.im] as [number, number]));
}

const R = Math.SQRT1_2;
const PRESETS: Record<2 | 4, Array<{ name: string; make: () => MatrixEntries }>> = {
  2: [
    { name: "Identity", make: () => [[1, 0], [0, 0], [0, 0], [1, 0]] },
    { name: "Hadamard", make: () => [[R, 0], [R, 0], [R, 0], [-R, 0]] },
    { name: "√Y", make: () => [[0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [0.5, 0.5]] },
    { name: "Random", make: () => randomUnitary(2) },
  ],
  4: [
    { name: "Identity", make: () => Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? [1, 0] : [0, 0]) as [number, number]) },
    {
      name: "√SWAP",
      make: () => {
        const m: MatrixEntries = Array.from({ length: 16 }, () => [0, 0] as [number, number]);
        m[0] = [1, 0];
        m[15] = [1, 0];
        m[5] = [0.5, 0.5];
        m[6] = [0.5, -0.5];
        m[9] = [0.5, -0.5];
        m[10] = [0.5, 0.5];
        return m;
      },
    },
    { name: "Random", make: () => randomUnitary(4) },
  ],
};

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

export default function MatrixEditor({
  size,
  value,
  onChange,
}: {
  size: 2 | 4;
  value: MatrixEntries | undefined;
  onChange: (entries: MatrixEntries) => void;
}) {
  const [text, setText] = useState(() => (value ? matrixToText(value) : ""));

  useEffect(() => {
    if (value) setText(matrixToText(value));
  }, [value]);

  const parsed = useMemo(() => {
    try {
      const entries = textToMatrix(text, size);
      return { entries, error: null as string | null, unitarity: unitarityError(entries) };
    } catch (error) {
      return { entries: null, error: error instanceof Error ? error.message : "Can't read the matrix", unitarity: Infinity };
    }
  }, [text, size]);

  const ok = parsed.entries && parsed.unitarity < 1e-6;

  return (
    <div>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={size}
        spellCheck={false}
        aria-label={`${size}×${size} matrix, one row per line, entries separated by commas`}
        className="w-full bg-[#13213a] p-2 font-mono text-[11px] leading-5 text-white outline-none focus:bg-[#1a2c4c]"
      />
      <p className="mt-1 text-[10px] leading-4 text-slate-500">
        One row per line, entries separated by commas. Use i for √−1, e.g. <code>1/sqrt(2)</code>, <code>-i/sqrt(2)</code>, <code>exp(i*pi/4)</code>.
      </p>
      {parsed.error ? (
        <p className="mt-1 text-[11px] text-red-300">{parsed.error}</p>
      ) : (
        <p className={`mt-1 text-[11px] ${ok ? "text-emerald-300" : "text-red-300"}`}>
          {ok ? "Unitary ✓" : `Not unitary: U†U differs from I by ${parsed.unitarity.toExponential(1)}`}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        <button
          type="button"
          disabled={!ok}
          onClick={() => parsed.entries && onChange(parsed.entries)}
          className="bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
        >
          Apply
        </button>
        {PRESETS[size].map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => {
              const entries = preset.make();
              setText(matrixToText(entries));
              onChange(entries);
            }}
            className="bg-[#13213a] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-[#1a2c4c]"
          >
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
}
