/**
 * Tiny, safe arithmetic evaluator for gate angles ("pi/4", "2*theta",
 * "-gamma + 0.1", "acos(1/3)"). No eval(): a recursive-descent parser
 * over numbers, named symbols, + - * / ^, parentheses and a fixed set
 * of functions.
 */

import type { GateParam } from "./types";

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  tau: 2 * Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  abs: Math.abs,
};

type Token =
  | { kind: "num"; value: number }
  | { kind: "id"; value: string }
  | { kind: "op"; value: string };

export class ExpressionError extends Error {}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const match = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(
        source.slice(i),
      );

      if (!match) {
        throw new ExpressionError(`Bad number near "${source.slice(i)}"`);
      }

      tokens.push({ kind: "num", value: Number(match[0]) });
      i += match[0].length;
      continue;
    }

    if (/[A-Za-z_π]/.test(ch)) {
      const match = /^[A-Za-z_π][A-Za-z0-9_]*/.exec(source.slice(i));
      tokens.push({ kind: "id", value: match![0] });
      i += match![0].length;
      continue;
    }

    if ("+-*/^(),".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i++;
      continue;
    }

    throw new ExpressionError(`Unexpected "${ch}"`);
  }

  return tokens;
}

/** Collect the free symbol names used in an expression. */
export function expressionSymbols(source: string): string[] {
  const names = new Set<string>();

  try {
    const tokens = tokenize(source);

    tokens.forEach((token, index) => {
      if (
        token.kind === "id" &&
        !(token.value in CONSTANTS) &&
        !(
          token.value in FUNCTIONS &&
          tokens[index + 1]?.kind === "op" &&
          tokens[index + 1].value === "("
        )
      ) {
        names.add(token.value);
      }
    });
  } catch {
    // Invalid expressions have no usable symbols.
  }

  return [...names];
}

export function evaluateExpression(
  source: string,
  symbols: Record<string, number> = {},
): number {
  const tokens = tokenize(source);
  let pos = 0;

  const peek = () => tokens[pos];

  const isOp = (value: string) => {
    const token = peek();
    return token?.kind === "op" && token.value === value;
  };

  function expect(value: string) {
    if (!isOp(value)) {
      throw new ExpressionError(`Expected "${value}"`);
    }

    pos++;
  }

  // expr := term (('+'|'-') term)*
  function expr(): number {
    let value = term();

    while (isOp("+") || isOp("-")) {
      const op = (tokens[pos++] as { value: string }).value;
      const right = term();
      value = op === "+" ? value + right : value - right;
    }

    return value;
  }

  // term := unary (('*'|'/') unary | implicit-multiply unary)*
  function term(): number {
    let value = unary();

    for (;;) {
      if (isOp("*") || isOp("/")) {
        const op = (tokens[pos++] as { value: string }).value;
        const right = unary();
        value = op === "*" ? value * right : value / right;
        continue;
      }

      // Implicit multiplication: "2pi", "3 theta", "2(x+1)".
      const next = peek();

      if (
        next &&
        (next.kind === "id" ||
          next.kind === "num" ||
          (next.kind === "op" && next.value === "("))
      ) {
        value *= unary();
        continue;
      }

      return value;
    }
  }

  // unary := ('-'|'+') unary | power
  function unary(): number {
    if (isOp("-")) {
      pos++;
      return -unary();
    }

    if (isOp("+")) {
      pos++;
      return unary();
    }

    return power();
  }

  // power := atom ('^' unary)?   (right-associative)
  function power(): number {
    const base = atom();

    if (isOp("^")) {
      pos++;
      return base ** unary();
    }

    return base;
  }

  function atom(): number {
    const token = peek();

    if (!token) {
      throw new ExpressionError("Unexpected end of expression");
    }

    if (token.kind === "num") {
      pos++;
      return token.value;
    }

    if (token.kind === "id") {
      pos++;

      if (token.value in FUNCTIONS && isOp("(")) {
        pos++;
        const argument = expr();
        expect(")");
        return FUNCTIONS[token.value](argument);
      }

      if (token.value in symbols) {
        return symbols[token.value];
      }

      if (token.value in CONSTANTS) {
        return CONSTANTS[token.value];
      }

      throw new ExpressionError(`Unknown parameter "${token.value}"`);
    }

    if (token.value === "(") {
      pos++;
      const value = expr();
      expect(")");
      return value;
    }

    throw new ExpressionError(`Unexpected "${token.value}"`);
  }

  if (tokens.length === 0) {
    throw new ExpressionError("Empty expression");
  }

  const value = expr();

  if (pos < tokens.length) {
    throw new ExpressionError(
      `Unexpected "${(tokens[pos] as { value: string | number }).value}"`,
    );
  }

  if (!Number.isFinite(value)) {
    throw new ExpressionError("Expression is not a finite number");
  }

  return value;
}

export function resolveParam(
  param: GateParam,
  symbols: Record<string, number> = {},
): number {
  if (typeof param === "number") {
    if (!Number.isFinite(param)) {
      throw new ExpressionError("Angle is not a finite number");
    }

    return param;
  }

  return evaluateExpression(param, symbols);
}

/** Pretty-print an angle as a multiple of π when it is a simple fraction. */
export function formatAngle(value: number): string {
  if (Math.abs(value) < 1e-12) {
    return "0";
  }

  const ratio = value / Math.PI;

  for (const denominator of [1, 2, 3, 4, 6, 8, 12, 16]) {
    const numerator = ratio * denominator;

    if (
      Math.abs(numerator - Math.round(numerator)) < 1e-9 &&
      Math.abs(Math.round(numerator)) <= 64
    ) {
      const n = Math.round(numerator);
      const sign = n < 0 ? "-" : "";
      const top = Math.abs(n) === 1 ? "π" : `${Math.abs(n)}π`;
      return denominator === 1 ? `${sign}${top}` : `${sign}${top}/${denominator}`;
    }
  }

  return value.toFixed(3);
}

export function formatParam(param: GateParam): string {
  return typeof param === "number" ? formatAngle(param) : param;
}
