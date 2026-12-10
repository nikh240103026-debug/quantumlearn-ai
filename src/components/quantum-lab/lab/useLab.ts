"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";

import type {
  CircuitDocument,
  CircuitGate,
  CustomGateDefinition,
  NoiseModel,
} from "@/lib/quantum/types";
import {
  MAX_COLUMNS,
  MAX_QUBITS,
  createDocument,
  createGateId,
  decodeShareLink,
  conditionBits,
  getOccupiedQubits,
  normalizeGate,
  operationSpan,
  parseDocument,
  shiftOperation,
} from "@/lib/quantum/circuit";

export const AUTOSAVE_KEY = "quantumlearn.lab.v2.autosave";

/** What Ctrl+C puts on the clipboard (JSON text, so it also works across tabs). */
export type ClipboardPayload = {
  type: "quantumlearn/ops";
  ops: CircuitGate[];
  blocks: CustomGateDefinition[];
};

export function isClipboardPayload(value: unknown): value is ClipboardPayload {
  return Boolean(value && typeof value === "object" && (value as { type?: unknown }).type === "quantumlearn/ops" && Array.isArray((value as { ops?: unknown }).ops));
}

type State = {
  doc: CircuitDocument;
  past: CircuitDocument[];
  future: CircuitDocument[];
  selection: string[];
  /** Ids of ops the learner can't edit (challenge scaffolding). */
  locked: string[];
};

type Action =
  | { type: "commit"; doc: CircuitDocument }
  | { type: "replace"; doc: CircuitDocument; locked?: string[] }
  | { type: "load"; doc: CircuitDocument; locked: string[] }
  | { type: "silent"; doc: CircuitDocument }
  | { type: "select"; ids: string[] }
  | { type: "undo" }
  | { type: "redo" };

const HISTORY_LIMIT = 200;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "commit":
      if (action.doc === state.doc) return state;
      return {
        ...state,
        doc: action.doc,
        past: [...state.past, state.doc].slice(-HISTORY_LIMIT),
        future: [],
        selection: state.selection.filter((id) => action.doc.ops.some((op) => op.id === id)),
      };
    case "replace":
      return {
        doc: action.doc,
        past: [],
        future: [],
        selection: [],
        locked: action.locked ?? [],
      };
    case "load":
      // Open a template, file or challenge but keep Undo back to the old circuit.
      return {
        doc: action.doc,
        past: [...state.past, state.doc].slice(-HISTORY_LIMIT),
        future: [],
        selection: [],
        locked: action.locked,
      };
    case "silent":
      // Change without a history entry (e.g. every optimiser step).
      return { ...state, doc: action.doc };
    case "select":
      return { ...state, selection: action.ids };
    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        ...state,
        doc: previous,
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future],
        selection: [],
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        doc: next,
        past: [...state.past, state.doc],
        future: state.future.slice(1),
        selection: [],
      };
    }
  }
}

/** Does `op` fit at its position without overlapping other ops' spans? */
export function fits(
  doc: CircuitDocument,
  op: CircuitGate,
  ignore: string[] = [],
): boolean {
  const qubits = getOccupiedQubits(op, doc.blocks);
  if (qubits.some((q) => q < 0 || q >= doc.qubits)) return false;
  if (new Set(qubits).size !== qubits.length) return false;
  if (op.column < 0 || op.column >= MAX_COLUMNS) return false;

  const [lo, hi] = operationSpan(op, doc.blocks);

  return !doc.ops.some((other) => {
    if (other.id === op.id || ignore.includes(other.id) || other.column !== op.column) return false;
    const [a, b] = operationSpan(other, doc.blocks);
    return a <= hi && lo <= b;
  });
}

function growColumns(doc: CircuitDocument): CircuitDocument {
  const last = doc.ops.reduce((max, op) => Math.max(max, op.column), -1);
  const columns = Math.min(MAX_COLUMNS, Math.max(doc.columns, last + 3));
  return columns === doc.columns ? doc : { ...doc, columns };
}

function initialDocument(): CircuitDocument {
  return createDocument(2, []);
}

export function useLab() {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    doc: initialDocument(),
    past: [],
    future: [],
    selection: [],
    locked: [],
  }));

  const loadedRef = useRef(false);

  // Restore: share link (#c=...) wins over the autosaved session.
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;

    try {
      const hash = window.location.hash;
      const match = /[#&]c=([A-Za-z0-9_-]+)/.exec(hash);
      if (match) {
        dispatch({ type: "replace", doc: decodeShareLink(match[1]) });
        return;
      }
    } catch {
      // Ignore a broken link and fall back to the autosave.
    }

    try {
      const saved = window.localStorage.getItem(AUTOSAVE_KEY);
      if (saved) dispatch({ type: "replace", doc: parseDocument(JSON.parse(saved)) });
    } catch {
      // Storage may be unavailable (private mode); start empty.
    }
  }, []);

  // Autosave (debounced).
  useEffect(() => {
    if (!loadedRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(state.doc));
      } catch {
        // Not critical.
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [state.doc]);

  const doc = state.doc;
  const lockedSet = useMemo(() => new Set(state.locked), [state.locked]);

  const commit = useCallback((next: CircuitDocument) => {
    dispatch({ type: "commit", doc: growColumns(next) });
  }, []);

  const replace = useCallback((next: CircuitDocument, locked: string[] = []) => {
    dispatch({ type: "replace", doc: growColumns(next), locked });
  }, []);

  /** Replace the circuit with another one; Undo brings the old circuit back. */
  const load = useCallback((next: CircuitDocument, locked: string[] = []) => {
    dispatch({ type: "load", doc: growColumns(next), locked });
  }, []);

  const select = useCallback((ids: string[]) => dispatch({ type: "select", ids }), []);

  /** Add an op if it fits. Returns false (and does nothing) otherwise. */
  const addOp = useCallback(
    (op: Omit<CircuitGate, "id">): CircuitGate | null => {
      const full = normalizeGate({ ...op, id: createGateId() });
      if (!fits(doc, full)) return null;
      commit({ ...doc, ops: [...doc.ops, full] });
      dispatch({ type: "select", ids: [full.id] });
      return full;
    },
    [doc, commit],
  );

  const updateOp = useCallback(
    (id: string, patch: Partial<CircuitGate>): string | null => {
      if (lockedSet.has(id)) return "This gate is part of the challenge and can't be changed.";
      const current = doc.ops.find((op) => op.id === id);
      if (!current) return null;
      const next = { ...current, ...patch };
      (Object.keys(next) as Array<keyof CircuitGate>).forEach((key) => {
        if (next[key] === undefined) delete next[key];
      });
      if (next.controls && next.controls.length === 0) delete next.controls;
      if (!fits(doc, next)) return "That change would overlap another gate in this column.";
      commit({ ...doc, ops: doc.ops.map((op) => (op.id === id ? next : op)) });
      return null;
    },
    [doc, commit, lockedSet],
  );

  const removeOps = useCallback(
    (ids: string[]) => {
      const removable = ids.filter((id) => !lockedSet.has(id));
      if (!removable.length) return;
      commit({ ...doc, ops: doc.ops.filter((op) => !removable.includes(op.id)) });
      dispatch({ type: "select", ids: [] });
    },
    [doc, commit, lockedSet],
  );

  /** Move ops by (dq, dc). All-or-nothing. */
  const moveOps = useCallback(
    (ids: string[], dq: number, dc: number): boolean => {
      const movable = ids.filter((id) => !lockedSet.has(id));
      if (!movable.length || (dq === 0 && dc === 0)) return false;
      const moved = doc.ops.map((op) =>
        movable.includes(op.id) ? shiftOperation(op, op.qubit + dq, op.column + dc) : op,
      );
      const trial = { ...doc, ops: moved };
      const ok = moved.filter((op) => movable.includes(op.id)).every((op) => fits(trial, op));
      if (!ok) return false;
      commit(trial);
      return true;
    },
    [doc, commit, lockedSet],
  );

  /** Copy ops, placing them after the last used column. */
  const duplicateOps = useCallback(
    (ids: string[]) => {
      const source = doc.ops.filter((op) => ids.includes(op.id));
      if (!source.length) return;
      const minColumn = Math.min(...source.map((op) => op.column));
      const lastColumn = doc.ops.reduce((max, op) => Math.max(max, op.column), -1);
      const offset = lastColumn + 1 - minColumn;
      if (lastColumn + 1 + (Math.max(...source.map((op) => op.column)) - minColumn) >= MAX_COLUMNS) return;
      const copies = source.map((op) => ({ ...op, id: createGateId(), column: op.column + offset }));
      commit({ ...doc, ops: [...doc.ops, ...copies] });
      dispatch({ type: "select", ids: copies.map((op) => op.id) });
    },
    [doc, commit],
  );

  /** Insert an empty column before `column` (shifts later ops right). */
  const insertColumn = useCallback(
    (column: number) => {
      if (doc.columns >= MAX_COLUMNS) return;
      commit({
        ...doc,
        columns: doc.columns + 1,
        ops: doc.ops.map((op) => (op.column >= column ? { ...op, column: op.column + 1 } : op)),
      });
    },
    [doc, commit],
  );

  /** Delete a column and its ops (shifts later ops left). */
  const deleteColumn = useCallback(
    (column: number) => {
      if (doc.ops.some((op) => op.column === column && lockedSet.has(op.id))) return;
      commit({
        ...doc,
        columns: Math.max(8, doc.columns - 1),
        ops: doc.ops
          .filter((op) => op.column !== column)
          .map((op) => (op.column > column ? { ...op, column: op.column - 1 } : op)),
      });
    },
    [doc, commit, lockedSet],
  );

  /** Remove empty columns by shifting every op left as far as it goes. */
  const compact = useCallback(() => {
    const used = [...new Set(doc.ops.map((op) => op.column))].sort((a, b) => a - b);
    const map = new Map(used.map((column, index) => [column, index]));
    commit({ ...doc, ops: doc.ops.map((op) => ({ ...op, column: map.get(op.column)! })) });
  }, [doc, commit]);

  const setQubits = useCallback(
    (value: number) => {
      const qubits = Math.max(1, Math.min(MAX_QUBITS, value));
      if (qubits === doc.qubits) return;
      const ops = doc.ops.filter((op) => {
        const occupied = getOccupiedQubits(op, doc.blocks);
        return occupied.every((q) => q < qubits) && (!op.condition || conditionBits(op.condition).every((q) => q < qubits));
      });
      if (doc.ops.some((op) => lockedSet.has(op.id) && !ops.includes(op))) return;
      commit({ ...doc, qubits, ops });
    },
    [doc, commit, lockedSet],
  );

  const setParam = useCallback(
    (name: string, value: number | null) => {
      const params = { ...doc.params };
      if (value === null) delete params[name];
      else params[name] = value;
      commit({ ...doc, params });
    },
    [doc, commit],
  );

  /** Set many params at once without flooding history (optimiser runs). */
  const setParamsSilently = useCallback(
    (params: Record<string, number>) => {
      dispatch({ type: "silent", doc: { ...doc, params: { ...doc.params, ...params } } });
    },
    [doc],
  );

  const setNoise = useCallback(
    (noise: NoiseModel | null) => commit({ ...doc, noise }),
    [doc, commit],
  );

  const setObservable = useCallback(
    (observable: string) => commit({ ...doc, observable }),
    [doc, commit],
  );

  const setName = useCallback(
    (name: string) => commit({ ...doc, name: name.slice(0, 120) }),
    [doc, commit],
  );

  const addBlock = useCallback(
    (block: CustomGateDefinition) => {
      if (doc.blocks.some((item) => item.id === block.id)) return;
      commit({ ...doc, blocks: [...doc.blocks, block] });
    },
    [doc, commit],
  );

  const removeBlock = useCallback(
    (id: string) => {
      commit({
        ...doc,
        blocks: doc.blocks.filter((block) => block.id !== id),
        ops: doc.ops.filter((op) => op.blockId !== id),
      });
    },
    [doc, commit],
  );

  /** Turn the selected ops into a reusable block and put one instance in their place. */
  const makeBlockFromSelection = useCallback(
    (name: string): string | null => {
      const selected = doc.ops.filter((op) => state.selection.includes(op.id));
      if (selected.length < 1) return "Select one or more gates first (Shift+click to add).";
      if (selected.some((op) => lockedSet.has(op.id))) return "Challenge gates can't be turned into a block.";
      if (selected.some((op) => op.condition)) return "Gates with classical conditions can't go inside a block.";

      const qubits = selected.flatMap((op) => getOccupiedQubits(op, doc.blocks));
      const lo = Math.min(...qubits);
      const hi = Math.max(...qubits);
      const minColumn = Math.min(...selected.map((op) => op.column));
      const maxColumn = Math.max(...selected.map((op) => op.column));

      const blocking = doc.ops.some(
        (op) =>
          !state.selection.includes(op.id) &&
          op.column >= minColumn &&
          op.column <= maxColumn &&
          (() => {
            const [a, b] = operationSpan(op, doc.blocks);
            return a <= hi && lo <= b;
          })(),
      );
      if (blocking) return "Other gates sit between the selected ones. Select a solid rectangle of gates.";

      const block: CustomGateDefinition = {
        id: `custom-${createGateId().slice(0, 8)}`,
        name: name.trim().slice(0, 24) || "U",
        size: hi - lo + 1,
        ops: selected.map((op) => ({ ...shiftOperation(op, op.qubit - lo, op.column - minColumn), id: createGateId() })),
        description: `Custom gate built from ${selected.length} operation(s).`,
      };

      const instance: CircuitGate = { id: createGateId(), gate: "BLOCK", blockId: block.id, qubit: lo, column: minColumn };

      commit({
        ...doc,
        blocks: [...doc.blocks, block],
        ops: [...doc.ops.filter((op) => !state.selection.includes(op.id)), instance],
      });
      dispatch({ type: "select", ids: [instance.id] });
      return null;
    },
    [doc, commit, state.selection, lockedSet],
  );

  /** Selected ops as a clipboard payload (columns relative to the first one). */
  const copyOps = useCallback(
    (ids: string[]): ClipboardPayload | null => {
      const source = doc.ops.filter((op) => ids.includes(op.id));
      if (!source.length) return null;
      const first = Math.min(...source.map((op) => op.column));
      const blockIds = new Set(source.filter((op) => op.gate === "BLOCK").map((op) => op.blockId));
      return {
        type: "quantumlearn/ops",
        ops: source.map((op) => ({ ...op, column: op.column - first })),
        blocks: doc.blocks.filter((block) => blockIds.has(block.id)),
      };
    },
    [doc],
  );

  /** Paste ops at `column` (default: after the last used column). Returns an error message or null. */
  const pasteOps = useCallback(
    (payload: ClipboardPayload, column?: number): string | null => {
      const start = column ?? doc.ops.reduce((max, op) => Math.max(max, op.column), -1) + 1;
      const blocks = [...doc.blocks];
      for (const block of payload.blocks ?? []) {
        if (!blocks.some((b) => b.id === block.id)) blocks.push(block);
      }
      const trial = { ...doc, blocks };
      const added: CircuitGate[] = [];
      for (const raw of payload.ops) {
        const op = normalizeGate({ ...raw, id: createGateId(), column: raw.column + start });
        if (getOccupiedQubits(op, blocks).some((q) => q >= doc.qubits)) {
          return `The copied gates use ${Math.max(...payload.ops.flatMap((o) => getOccupiedQubits(normalizeGate(o), blocks))) + 1} qubits; add qubits first.`;
        }
        if (op.column >= MAX_COLUMNS) return `Pasting there would go past the ${MAX_COLUMNS}-column limit.`;
        if (!fits({ ...trial, ops: [...doc.ops, ...added] }, op)) return "Not enough free space there. Paste into empty columns, or insert columns first.";
        added.push(op);
      }
      commit({ ...trial, ops: [...doc.ops, ...added] });
      dispatch({ type: "select", ids: added.map((op) => op.id) });
      return null;
    },
    [doc, commit],
  );

  const clear = useCallback(() => {
    commit({ ...doc, ops: doc.ops.filter((op) => lockedSet.has(op.id)) });
    dispatch({ type: "select", ids: [] });
  }, [doc, commit, lockedSet]);

  return {
    doc,
    selection: state.selection,
    locked: lockedSet,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
    commit,
    replace,
    load,
    select,
    addOp,
    updateOp,
    removeOps,
    moveOps,
    duplicateOps,
    insertColumn,
    deleteColumn,
    compact,
    setQubits,
    setParam,
    setParamsSilently,
    setNoise,
    setObservable,
    setName,
    addBlock,
    removeBlock,
    makeBlockFromSelection,
    clear,
    copyOps,
    pasteOps,
  };
}

export type Lab = ReturnType<typeof useLab>;
