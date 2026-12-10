/**
 * OpenQASM 2.0 / 3.0 export and import.
 */

import type { CircuitGate, CustomGateDefinition, PrimitiveOp } from "./types";
import { conditionBits, createGateId, flattenCircuit, MAX_QUBITS } from "./circuit";
import { DecomposeError, qasmFriendly } from "./decompose";
import { invertOperation } from "./gates";
import { evaluateExpression, formatAngle } from "./expr";
import type { PrimitiveGate } from "./gates";

function qasmAngle(value: number): string {
  const text = formatAngle(value);
  if (!text.includes("π")) return String(Number(value.toPrecision(15)));
  return text.replace(/^(-?)π/, "$1pi").replace(/^(-?)(\d+)π/, "$1$2*pi");
}

export class QasmExportError extends Error {}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

function qasm2Name(op: PrimitiveOp): string {
  const c = op.controls?.length ?? 0;
  const base: Record<string, string> = {
    I: "id", X: "x", Y: "y", Z: "z", H: "h", S: "s", SDG: "sdg", T: "t", TDG: "tdg",
    SX: "sx", SXDG: "sxdg", RX: "rx", RY: "ry", RZ: "rz", P: "u1", U: "u3", SWAP: "swap",
    RXX: "rxx", RZZ: "rzz",
  };

  if (c === 0 && base[op.gate]) return base[op.gate];

  const controlled: Record<string, Record<number, string>> = {
    X: { 1: "cx", 2: "ccx", 3: "c3x", 4: "c4x" },
    Y: { 1: "cy" },
    Z: { 1: "cz" },
    H: { 1: "ch" },
    P: { 1: "cu1" },
    RX: { 1: "crx" },
    RY: { 1: "cry" },
    RZ: { 1: "crz" },
    U: { 1: "cu3" },
    SX: { 1: "csx" },
    SWAP: { 1: "cswap" },
  };

  const name = controlled[op.gate]?.[c];
  if (name) return name;

  throw new QasmExportError(
    `OpenQASM 2 has no standard gate for ${op.gate} with ${c} control(s). Export as OpenQASM 3 instead.`,
  );
}

export function exportQasm2(
  qubits: number,
  circuit: CircuitGate[],
  blocks: CustomGateDefinition[] = [],
  params: Record<string, number> = {},
): string {
  let ops: PrimitiveOp[];
  try {
    ops = qasmFriendly(flattenCircuit(circuit, blocks, params), { keepGlobalPhase: false });
  } catch (error) {
    if (error instanceof DecomposeError) throw new QasmExportError(error.message);
    throw error;
  }
  const lines = ["OPENQASM 2.0;", 'include "qelib1.inc";', "", `qreg q[${qubits}];`];
  const needsBits = ops.some((op) => op.gate === "M" || op.condition);

  // OpenQASM 2 can only test whole registers, so use one 1-bit register per qubit.
  if (needsBits) {
    for (let q = 0; q < qubits; q++) lines.push(`creg c${q}[1];`);
  }

  lines.push("");

  // Controlled S, S†, T, T† are controlled phases, which qelib1 calls cu1.
  const PHASE_OF: Partial<Record<PrimitiveOp["gate"], number>> = { S: Math.PI / 2, SDG: -Math.PI / 2, T: Math.PI / 4, TDG: -Math.PI / 4 };
  ops = ops.map((op) =>
    op.controls?.length && PHASE_OF[op.gate] !== undefined ? { ...op, gate: "P", params: [PHASE_OF[op.gate]!] } : op,
  );

  for (const op of ops) {
    let line: string;

    if (op.gate === "M") line = `measure q[${op.qubit}] -> c${op.qubit}[0];`;
    else if (op.gate === "RESET") line = `reset q[${op.qubit}];`;
    else if (op.gate === "BARRIER") line = "barrier q;";
    else if (op.gate === "Z" && op.controls?.length === 2) {
      // CCZ = H · CCX · H on the target
      const [a, b] = op.controls;
      line = `h q[${op.qubit}]; ccx q[${a}],q[${b}],q[${op.qubit}]; h q[${op.qubit}];`;
    } else if (op.gate === "RYY") {
      if (op.controls?.length) throw new QasmExportError("Controlled RYY needs OpenQASM 3.");
      const [a, b] = [op.qubit, op.target2!];
      const t = qasmAngle(op.params![0]);
      // exp(−iθ/2 Y⊗Y) = V exp(−iθ/2 Z⊗Z) V† with V = RX(π/2)⊗RX(π/2)
      line = `rx(-pi/2) q[${a}]; rx(-pi/2) q[${b}]; rzz(${t}) q[${a}],q[${b}]; rx(pi/2) q[${a}]; rx(pi/2) q[${b}];`;
    } else {
      const name = qasm2Name(op);
      const args = op.params?.length ? `(${op.params.map(qasmAngle).join(",")})` : "";
      const qs = [...(op.controls ?? []), op.qubit, ...(op.target2 !== undefined ? [op.target2] : [])]
        .map((q) => `q[${q}]`)
        .join(",");
      line = `${name}${args} ${qs};`;
    }

    if (op.condition) {
      const bits = conditionBits(op.condition);
      if (bits.length > 1) {
        throw new QasmExportError("OpenQASM 2 can't test several measured bits at once. Export as OpenQASM 3 instead.");
      }
      const test = `if(c${bits[0]}==${op.condition.value})`;
      line = line
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => `${test} ${part};`)
        .join(" ");
    }

    lines.push(line);
  }

  return lines.join("\n");
}

export function exportQasm3(
  qubits: number,
  circuit: CircuitGate[],
  blocks: CustomGateDefinition[] = [],
  params: Record<string, number> = {},
): string {
  let ops: PrimitiveOp[];
  try {
    ops = qasmFriendly(flattenCircuit(circuit, blocks, params), { keepGlobalPhase: true });
  } catch (error) {
    if (error instanceof DecomposeError) throw new QasmExportError(error.message);
    throw error;
  }
  const used = new Set(ops.map((op) => op.gate));
  const header = ["OPENQASM 3.0;", 'include "stdgates.inc";', ""];
  const defs: string[] = [];

  if (used.has("SXDG")) defs.push("gate sxdg a { inv @ sx a; }");
  if (used.has("RZZ") || used.has("RXX") || used.has("RYY")) defs.push("gate rzz(theta) a, b { cx a, b; rz(theta) b; cx a, b; }");
  if (used.has("RXX")) defs.push("gate rxx(theta) a, b { h a; h b; rzz(theta) a, b; h a; h b; }");
  if (used.has("RYY")) defs.push("gate ryy(theta) a, b { rx(-pi/2) a; rx(-pi/2) b; rzz(theta) a, b; rx(pi/2) a; rx(pi/2) b; }");

  const lines = [...header, ...defs, ...(defs.length ? [""] : []), `qubit[${qubits}] q;`, `bit[${qubits}] c;`, ""];
  const names: Record<string, string> = {
    I: "id", X: "x", Y: "y", Z: "z", H: "h", S: "s", SDG: "sdg", T: "t", TDG: "tdg", SX: "sx", SXDG: "sxdg",
    RX: "rx", RY: "ry", RZ: "rz", P: "p", U: "U", SWAP: "swap", RXX: "rxx", RYY: "ryy", RZZ: "rzz",
  };

  for (const op of ops) {
    let line: string;

    if (op.gate === "M") line = `c[${op.qubit}] = measure q[${op.qubit}];`;
    else if (op.gate === "RESET") line = `reset q[${op.qubit}];`;
    else if (op.gate === "BARRIER") line = "barrier q;";
    else if (op.gate === "GPHASE") line = `gphase(${qasmAngle(op.params?.[0] ?? 0)});`;
    else {
      const controls = op.controls ?? [];
      const prefix = controls.length === 0 ? "" : controls.length === 1 ? "ctrl @ " : `ctrl(${controls.length}) @ `;
      const args = op.params?.length ? `(${op.params.map(qasmAngle).join(", ")})` : "";
      const qs = [...controls, op.qubit, ...(op.target2 !== undefined ? [op.target2] : [])].map((q) => `q[${q}]`).join(", ");
      line = `${prefix}${names[op.gate]}${args} ${qs};`;
    }

    if (op.condition) {
      const bits = conditionBits(op.condition);
      const test = bits
        .map((q, i) => `c[${q}] == ${(op.condition!.value >> (bits.length - 1 - i)) & 1}`)
        .join(" && ");
      line = `if (${test}) { ${line} }`;
    }

    lines.push(line);
  }

  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

export class QasmImportError extends Error {
  constructor(message: string, public line?: number) {
    super(line ? `Line ${line}: ${message}` : message);
  }
}

type ImportedOp = Omit<CircuitGate, "id" | "column">;

type GateDef = { params: string[]; args: string[]; body: string };

/** name → (base gate, controls count, param transform) */
const GATE_MAP: Record<string, { gate: PrimitiveGate; controls: number; params?: (p: number[]) => number[]; phaseOnControl?: (p: number[]) => number }> = {
  id: { gate: "I", controls: 0 }, i: { gate: "I", controls: 0 },
  x: { gate: "X", controls: 0 }, y: { gate: "Y", controls: 0 }, z: { gate: "Z", controls: 0 },
  h: { gate: "H", controls: 0 }, s: { gate: "S", controls: 0 }, sdg: { gate: "SDG", controls: 0 },
  t: { gate: "T", controls: 0 }, tdg: { gate: "TDG", controls: 0 }, sx: { gate: "SX", controls: 0 },
  sxdg: { gate: "SXDG", controls: 0 }, rx: { gate: "RX", controls: 0 }, ry: { gate: "RY", controls: 0 },
  rz: { gate: "RZ", controls: 0 }, p: { gate: "P", controls: 0 }, phase: { gate: "P", controls: 0 },
  u1: { gate: "P", controls: 0 }, u3: { gate: "U", controls: 0 }, u: { gate: "U", controls: 0 },
  U: { gate: "U", controls: 0 },
  u2: { gate: "U", controls: 0, params: ([phi, lam]) => [Math.PI / 2, phi, lam] },
  swap: { gate: "SWAP", controls: 0 }, rxx: { gate: "RXX", controls: 0 }, ryy: { gate: "RYY", controls: 0 },
  rzz: { gate: "RZZ", controls: 0 },
  cx: { gate: "X", controls: 1 }, CX: { gate: "X", controls: 1 }, cnot: { gate: "X", controls: 1 },
  cy: { gate: "Y", controls: 1 }, cz: { gate: "Z", controls: 1 }, ch: { gate: "H", controls: 1 },
  cp: { gate: "P", controls: 1 }, cphase: { gate: "P", controls: 1 }, cu1: { gate: "P", controls: 1 },
  crx: { gate: "RX", controls: 1 }, cry: { gate: "RY", controls: 1 }, crz: { gate: "RZ", controls: 1 },
  cu3: { gate: "U", controls: 1 }, csx: { gate: "SX", controls: 1 },
  cu: { gate: "U", controls: 1, params: ([a, b, c]) => [a, b, c], phaseOnControl: (p) => p[3] ?? 0 },
  ccx: { gate: "X", controls: 2 }, toffoli: { gate: "X", controls: 2 }, ccz: { gate: "Z", controls: 2 },
  c3x: { gate: "X", controls: 3 }, c4x: { gate: "X", controls: 4 },
  cswap: { gate: "SWAP", controls: 1 }, fredkin: { gate: "SWAP", controls: 1 },
  iswap: { gate: "ISWAP", controls: 0 }, ecr: { gate: "ECR", controls: 0 },
};

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

function splitArgs(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(current.trim());
      current = "";
    } else current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

export function importQasm(source: string): { qubits: number; ops: CircuitGate[] } {
  const clean = stripComments(source);
  const registers: Array<{ name: string; size: number; offset: number }> = [];
  const bitRegisters = new Map<string, { size: number; offset: number }>();
  const gateDefs = new Map<string, GateDef>();
  const ops: ImportedOp[] = [];
  let qubitCount = 0;
  let bitCount = 0;

  // Pull out gate definitions first (they contain braces and semicolons).
  const withoutDefs = clean.replace(
    /gate\s+([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?\s*([^{]*)\{([^}]*)\}/g,
    (_match, name: string, params: string | undefined, args: string, body: string) => {
      gateDefs.set(name, {
        params: params ? params.split(",").map((p) => p.trim()).filter(Boolean) : [],
        args: args.split(",").map((a) => a.trim()).filter(Boolean),
        body,
      });
      return "";
    },
  );

  const statements = withoutDefs
    .replace(/if\s*\(([^)]*)\)\s*\{([^}]*)\}/g, (_m, cond: string, body: string) =>
      body.split(";").filter((s) => s.trim()).map((s) => `if(${cond}) ${s.trim()};`).join(" "),
    )
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  const resolveQubit = (ref: string, lineNo: number): number[] => {
    const match = /^([A-Za-z_]\w*)\s*(?:\[\s*(\d+)\s*\])?$/.exec(ref.trim());
    if (!match) throw new QasmImportError(`Can't read qubit "${ref}".`, lineNo);
    const reg = registers.find((r) => r.name === match[1]);
    if (!reg) throw new QasmImportError(`Unknown register "${match[1]}".`, lineNo);
    if (match[2] === undefined) return Array.from({ length: reg.size }, (_, i) => reg.offset + i);
    const index = Number(match[2]);
    if (index >= reg.size) throw new QasmImportError(`${ref} is out of range.`, lineNo);
    return [reg.offset + index];
  };

  const resolveBit = (ref: string, lineNo: number): number => {
    const match = /^([A-Za-z_]\w*)\s*(?:\[\s*(\d+)\s*\])?$/.exec(ref.trim());
    if (!match) throw new QasmImportError(`Can't read bit "${ref}".`, lineNo);
    const reg = bitRegisters.get(match[1]);
    if (!reg) throw new QasmImportError(`Unknown classical register "${match[1]}".`, lineNo);
    return reg.offset + Number(match[2] ?? 0);
  };

  const angle = (expr: string, scope: Record<string, number>, lineNo: number) => {
    try {
      return evaluateExpression(expr, scope);
    } catch (error) {
      throw new QasmImportError(error instanceof Error ? error.message : "Bad angle", lineNo);
    }
  };

  // Bits measured from each qubit, so conditions can be mapped back to qubits.
  const bitToQubit = new Map<number, number>();

  function applyGate(
    rawName: string,
    paramValues: number[],
    qubitList: number[],
    lineNo: number,
    extraControls: number[],
    inverse: boolean,
    condition: CircuitGate["condition"],
    depth: number,
    extraOpen: number[] = [],
  ) {
    if (depth > 10) throw new QasmImportError("Gate definitions are nested too deeply.", lineNo);

    const def = gateDefs.get(rawName);

    if (def && !GATE_MAP[rawName]) {
      if (inverse) throw new QasmImportError(`"inv @" on the custom gate ${rawName} is not supported.`, lineNo);
      const scope: Record<string, number> = {};
      def.params.forEach((p, i) => (scope[p] = paramValues[i] ?? 0));
      const argMap = new Map(def.args.map((a, i) => [a, qubitList[i]]));
      for (const statement of def.body.split(";").map((s) => s.trim()).filter(Boolean)) {
        const parsed = /^([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?\s+(.+)$/.exec(statement);
        if (!parsed) throw new QasmImportError(`Can't read "${statement}" in gate ${rawName}.`, lineNo);
        const innerParams = parsed[2] ? splitArgs(parsed[2]).map((e) => angle(e, scope, lineNo)) : [];
        const innerQubits = splitArgs(parsed[3]).map((a) => {
          const q = argMap.get(a.trim());
          if (q === undefined) throw new QasmImportError(`Unknown argument "${a}" in gate ${rawName}.`, lineNo);
          return q;
        });
        applyGate(parsed[1], innerParams, innerQubits, lineNo, extraControls, false, condition, depth + 1, extraOpen);
      }
      return;
    }

    if (rawName === "gphase") {
      const theta = (inverse ? -1 : 1) * (paramValues[0] ?? 0);
      const all = [...extraControls];
      if (extraOpen.length) throw new QasmImportError("negctrl @ gphase is not supported.", lineNo);
      // Controlled global phase = a phase gate on the (last) control.
      if (all.length) {
        ops.push({ gate: "P", qubit: all[all.length - 1], params: [theta], ...(all.length > 1 ? { controls: all.slice(0, -1) } : {}), ...(condition ? { condition } : {}) });
      } else {
        ops.push({ gate: "GPHASE", qubit: 0, params: [theta], ...(condition ? { condition } : {}) });
      }
      return;
    }

    const spec = GATE_MAP[rawName];
    if (!spec) throw new QasmImportError(`Unsupported gate "${rawName}".`, lineNo);

    const controlCount = spec.controls;
    const controls = [...extraControls, ...qubitList.slice(0, controlCount)];
    const targets = qubitList.slice(controlCount);
    const params = spec.params ? spec.params(paramValues) : paramValues;

    const phase = spec.phaseOnControl?.(paramValues) ?? 0;
    if (phase && controls.length) {
      ops.push({ gate: "P", qubit: controls[controls.length - 1], controls: controls.length > 1 ? controls.slice(0, -1) : undefined, params: [inverse ? -phase : phase], condition });
    }

    let op: ImportedOp = { gate: spec.gate, qubit: targets[0] };
    if (targets.length > 1) op.target2 = targets[1];
    if (controls.length) op.controls = controls;
    if (extraOpen.length) op.negControls = [...extraOpen];
    if (params.length) op.params = params;
    if (condition) op.condition = condition;

    if (inverse) {
      const inverted = invertOperation({ ...op, id: "tmp", column: 0 });
      const { id: _id, column: _column, ...rest } = inverted;
      op = rest;
    }

    ops.push(op);
  }

  statements.forEach((statement, index) => {
    const lineNo = index + 1;
    let text = statement;

    if (/^OPENQASM/i.test(text) || /^include/.test(text)) return;

    let condition: CircuitGate["condition"];
    const cond = /^if\s*\(([^)]*)\)\s*(.+)$/.exec(text);

    if (cond) {
      const qubitsTested: number[] = [];
      let value = 0;

      for (const term of cond[1].split("&&")) {
        const eq = /^\s*([^=]+?)\s*==\s*(\d+)\s*$/.exec(term);
        if (!eq) throw new QasmImportError(`Can't read the condition "${cond[1].trim()}".`, lineNo);
        const name = eq[1].trim();
        const termValue = Number(eq[2]);
        const bitIndex = bitRegisters.has(name) && bitRegisters.get(name)!.size === 1
          ? bitRegisters.get(name)!.offset
          : /\[/.test(name) ? resolveBit(name, lineNo) : null;

        if (bitIndex === null) {
          throw new QasmImportError(`Conditions on a whole multi-bit register (${name}) are not supported. Test single bits, joined with &&.`, lineNo);
        }
        if (termValue > 1) throw new QasmImportError("A single bit can only equal 0 or 1.", lineNo);

        const qubit = bitToQubit.get(bitIndex);
        if (qubit === undefined) throw new QasmImportError(`Bit ${name} is tested before it is measured.`, lineNo);
        qubitsTested.push(qubit);
        value = value * 2 + termValue;
      }

      condition = qubitsTested.length === 1 ? { qubit: qubitsTested[0], value } : { qubits: qubitsTested, value };
      text = cond[2].trim();
    }

    let match: RegExpExecArray | null;

    if ((match = /^qreg\s+([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/.exec(text)) || (match = /^qubit\s*\[\s*(\d+)\s*\]\s*([A-Za-z_]\w*)$/.exec(text))) {
      const [name, size] = text.startsWith("qreg") ? [match[1], Number(match[2])] : [match[2], Number(match[1])];
      registers.push({ name, size, offset: qubitCount });
      qubitCount += size;
      return;
    }

    if ((match = /^qubit\s+([A-Za-z_]\w*)$/.exec(text))) {
      registers.push({ name: match[1], size: 1, offset: qubitCount });
      qubitCount += 1;
      return;
    }

    if ((match = /^creg\s+([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/.exec(text)) || (match = /^bit\s*\[\s*(\d+)\s*\]\s*([A-Za-z_]\w*)$/.exec(text))) {
      const [name, size] = text.startsWith("creg") ? [match[1], Number(match[2])] : [match[2], Number(match[1])];
      bitRegisters.set(name, { size, offset: bitCount });
      bitCount += size;
      return;
    }

    if ((match = /^bit\s+([A-Za-z_]\w*)$/.exec(text))) {
      bitRegisters.set(match[1], { size: 1, offset: bitCount });
      bitCount += 1;
      return;
    }

    // measure q[0] -> c[0];   or   c[0] = measure q[0];
    if ((match = /^measure\s+(.+?)\s*->\s*(.+)$/.exec(text)) || (match = /^(.+?)\s*=\s*measure\s+(.+)$/.exec(text))) {
      const [qRef, bRef] = text.startsWith("measure") ? [match[1], match[2]] : [match[2], match[1]];
      const qs = resolveQubit(qRef, lineNo);
      const bitName = bRef.trim();
      const bits = /\[/.test(bitName)
        ? [resolveBit(bitName, lineNo)]
        : Array.from({ length: bitRegisters.get(bitName)?.size ?? 0 }, (_, i) => bitRegisters.get(bitName)!.offset + i);
      qs.forEach((q, i) => {
        if (bits[i] !== undefined) bitToQubit.set(bits[i], q);
        ops.push({ gate: "M", qubit: q, condition });
      });
      return;
    }

    if ((match = /^reset\s+(.+)$/.exec(text))) {
      resolveQubit(match[1], lineNo).forEach((q) => ops.push({ gate: "RESET", qubit: q, condition }));
      return;
    }

    if (/^barrier\b/.test(text)) {
      return;
    }

    // Bare global phase: gphase(θ);
    const bare = /^gphase\s*\(([^)]*)\)$/.exec(text);
    if (bare) {
      applyGate("gphase", [angle(bare[1], {}, lineNo)], [], lineNo, [], false, condition, 0);
      return;
    }

    // [modifiers @] name[(params)] qubits — ctrl / negctrl consume qubits in order.
    const modifiers: Array<{ open: boolean; count: number }> = [];
    let inverse = false;
    let rest = text;

    for (;;) {
      const mod = /^(ctrl|inv|negctrl)\s*(?:\(\s*(\d+)\s*\))?\s*@\s*/.exec(rest);
      if (!mod) break;
      if (mod[1] === "inv") inverse = !inverse;
      else modifiers.push({ open: mod[1] === "negctrl", count: Number(mod[2] ?? 1) });
      rest = rest.slice(mod[0].length);
    }

    const gateMatch = /^([A-Za-z_]\w*)\s*(?:\(([^)]*(?:\([^)]*\)[^)]*)*)\))?\s+(.+)$/.exec(rest);
    if (!gateMatch) throw new QasmImportError(`Can't read "${text}".`, lineNo);

    const params = gateMatch[2] ? splitArgs(gateMatch[2]).map((e) => angle(e, {}, lineNo)) : [];
    const groups = splitArgs(gateMatch[3]).map((arg) => resolveQubit(arg, lineNo));
    const broadcast = Math.max(...groups.map((g) => g.length));
    const used = modifiers.reduce((sum, m) => sum + m.count, 0);

    for (let k = 0; k < broadcast; k++) {
      const qs = groups.map((g) => (g.length === 1 ? g[0] : g[k]));
      const extraControls: number[] = [];
      const extraOpen: number[] = [];
      let cursor = 0;
      for (const m of modifiers) {
        (m.open ? extraOpen : extraControls).push(...qs.slice(cursor, cursor + m.count));
        cursor += m.count;
      }
      applyGate(gateMatch[1], params, qs.slice(used), lineNo, extraControls, inverse, condition, 0, extraOpen);
    }
  });

  if (qubitCount === 0) throw new QasmImportError("No qubit register found (qreg q[n]; or qubit[n] q;).");
  if (qubitCount > MAX_QUBITS) throw new QasmImportError(`The lab supports up to ${MAX_QUBITS} qubits; this program uses ${qubitCount}.`);

  // ASAP scheduling into columns.
  const frontier = new Array<number>(qubitCount).fill(0);
  const placed: CircuitGate[] = ops.map((op) => {
    const touched = [
      ...(op.controls ?? []),
      ...(op.negControls ?? []),
      op.qubit,
      ...(op.target2 !== undefined ? [op.target2] : []),
      ...(op.condition ? conditionBits(op.condition) : []),
    ];
    const lo = Math.min(...touched);
    const hi = Math.max(...touched);
    let column = 0;
    for (let q = lo; q <= hi; q++) column = Math.max(column, frontier[q]);
    for (let q = lo; q <= hi; q++) frontier[q] = column + 1;
    return { ...op, id: createGateId(), column };
  });

  return { qubits: qubitCount, ops: placed };
}
