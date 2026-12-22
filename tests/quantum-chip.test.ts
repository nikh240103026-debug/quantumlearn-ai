import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import manilaJson from "../quantum-api/chips/manila.json";
import type { PrimitiveOp } from "@/lib/quantum/types";
import type { CircuitDocument } from "@/lib/quantum/types";
import {
  CHIPS,
  CHIP_LOADER_IDS,
  chipQiskitCode,
  circuitSignature,
  defaultChipFor,
  describeChange,
  getChip,
  interactingPairs,
  isChipId,
  loadChipData,
  mapSummary,
  unsupportedReason,
  workingQubits,
  type ChipData,
  type ChipFit,
  type ChipViewResult,
} from "@/lib/quantum/chips";
import { isChipViewResult } from "@/lib/quantum/backends/chip-runner";
import { chipTutorContext, EMPTY_CHIP_VIEW, type ChipViewState } from "@/components/quantum-lab/lab/chipState";
import { ChipPanelView } from "@/components/quantum-lab/lab/panels/ChipPanel";

/* ------------------------------------------------------------------ */
/* Mocks for the API route                                             */
/* ------------------------------------------------------------------ */

const auth = vi.hoisted(() => ({ user: null as null | { id: string } }));

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: auth.user }, error: null }) },
  }),
}));

vi.mock("@/lib/maintenance", () => ({
  featurePause: async () => null,
  maintenancePause: async () => null,
}));

import { POST } from "@/app/api/quantum-lab/chip/route";

const manila = manilaJson as unknown as ChipData;

const op = (gate: PrimitiveOp["gate"], qubit: number, column: number, extra: Partial<PrimitiveOp> = {}): PrimitiveOp => ({
  id: `${gate}-${qubit}-${column}`,
  gate,
  qubit,
  column,
  ...extra,
});

const bell: PrimitiveOp[] = [op("H", 0, 0), op("X", 1, 1, { controls: [0] })];

const fit: ChipFit = {
  layout: [
    { qubit: 0, start: 0, end: 0 },
    { qubit: 1, start: 1, end: 1 },
  ],
  activeQubits: [0, 1],
  routingQubits: [],
  connections: [[0, 1]],
  swaps: 0,
  before: { depth: 4, twoQubitGates: 1, gates: 4 },
  after: { depth: 4, twoQubitGates: 1, gates: 4 },
  nativeGates: ["cx", "id", "rz", "sx", "x"],
  seed: 11,
  fitTimeMs: 12,
};

const serviceResult: ChipViewResult = {
  success: true,
  chip: "manila",
  chipName: "IBM Manila",
  qubits: 2,
  fit,
  run: {
    shots: 1000,
    counts: { "00": 480, "11": 470, "01": 30, "10": 20 },
    probabilities: [0.48, 0.03, 0.02, 0.47],
    idealProbabilities: [0.5, 0, 0, 0.5],
    match: 95,
    method: "density_matrix",
    activeQubits: 2,
    runTimeMs: 120,
  },
  runSkipped: null,
};

function call(body: unknown) {
  return POST(new Request("http://localhost/api/quantum-lab/chip", { method: "POST", body: JSON.stringify(body) }));
}

function service(status: number, payload: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("/api/quantum-lab/chip", () => {
  beforeEach(() => {
    auth.user = { id: "user-1" };
    process.env.QUANTUM_API_URL = "http://quantum.test";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refuses signed-out users without calling the service", async () => {
    auth.user = null;
    const fetchMock = service(200, serviceResult);
    const response = await call({ chip: "manila", qubits: 2, circuit: bell });
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses unknown chips, including anything path-like", async () => {
    const fetchMock = service(200, serviceResult);
    for (const chip of ["../engine", "chips/manila", "MANILA", "index", "", 5, null]) {
      const response = await call({ chip, qubits: 2, circuit: bell });
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatch(/Unknown chip/);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses invalid circuits", async () => {
    const fetchMock = service(200, serviceResult);
    const bad = [
      { chip: "manila", qubits: 2, circuit: "nope" },
      { chip: "manila", qubits: 2, circuit: [op("X", 5, 0)] },
      { chip: "manila", qubits: 13, circuit: bell },
      { chip: "manila", qubits: 2, circuit: [{ ...op("H", 0, 0), gate: "EVIL" }] },
      { chip: "manila", qubits: 2, circuit: bell, shots: 0 },
      { chip: "manila", qubits: 2, circuit: bell, run: "yes" },
    ];
    for (const body of bad) expect((await call(body)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains empty and too-big circuits before calling the service", async () => {
    const fetchMock = service(200, serviceResult);
    const empty = await call({ chip: "manila", qubits: 2, circuit: [op("M", 0, 0)] });
    expect(empty.status).toBe(400);
    expect((await empty.json()).code).toBe("empty");
    const big = await call({ chip: "manila", qubits: 6, circuit: [op("H", 5, 0)] });
    expect(big.status).toBe(400);
    expect((await big.json()).error).toMatch(/only 5 working qubits/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the validated circuit and returns the service's answer", async () => {
    const fetchMock = service(200, serviceResult);
    const response = await call({ chip: "manila", qubits: 2, circuit: bell, shots: 1000, run: true });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(serviceResult);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://quantum.test/chip-view");
    expect(JSON.parse(String(init.body))).toMatchObject({ chip: "manila", qubits: 2, shots: 1000, run: true });
  });

  it("turns service replies into learner messages", async () => {
    service(404, { detail: "Not Found" });
    let response = await call({ chip: "manila", qubits: 2, circuit: bell });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "not-available", error: "Not available yet. Please try again later." });

    service(503, { detail: "The real-chip simulator is busy right now. Please try again in a moment." });
    response = await call({ chip: "manila", qubits: 2, circuit: bell });
    expect(await response.json()).toMatchObject({ code: "busy" });

    service(502, "<html>waking up</html>");
    response = await call({ chip: "manila", qubits: 2, circuit: bell });
    expect(await response.json()).toMatchObject({ code: "starting" });

    service(400, { detail: "The Real chip view doesn't support RESET yet." });
    response = await call({ chip: "manila", qubits: 2, circuit: bell });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/RESET/);

    service(200, { success: true, chip: "manila" });
    response = await call({ chip: "manila", qubits: 2, circuit: bell });
    expect(response.status).toBe(502);
  });
});

/* ------------------------------------------------------------------ */
/* Chip list and helpers                                               */
/* ------------------------------------------------------------------ */

describe("chip list", () => {
  it("matches the chip files, smallest first", () => {
    const files = readdirSync(join(__dirname, "../quantum-api/chips"))
      .filter((name) => name.endsWith(".json") && name !== "index.json")
      .map((name) => name.replace(/\.json$/, ""));
    expect(CHIPS.map((chip) => chip.id).sort()).toEqual(files.sort());
    expect([...CHIP_LOADER_IDS].sort()).toEqual(files.sort());
    expect(CHIPS.map((chip) => chip.qubits)).toEqual([...CHIPS.map((chip) => chip.qubits)].sort((a, b) => a - b));
    for (const id of files) {
      const data = JSON.parse(readFileSync(join(__dirname, `../quantum-api/chips/${id}.json`), "utf8"));
      expect(getChip(id)).toMatchObject({ name: data.name, qubits: data.qubits, fakeClass: data.fakeClass });
    }
  });

  it("only knows listed ids", () => {
    expect(isChipId("manila")).toBe(true);
    for (const value of ["../manila", "Manila", "index", "", undefined, 3]) expect(isChipId(value)).toBe(false);
  });

  it("defaults to the 5-qubit chip, or the smallest that fits", () => {
    expect(defaultChipFor(2).id).toBe("manila");
    expect(defaultChipFor(6).id).toBe("lagos");
    expect(defaultChipFor(8).id).toBe("guadalupe");
    expect(defaultChipFor(12).id).toBe("guadalupe");
    expect(workingQubits(getChip("kingston")!)).toBe(150);
  });

  it("loads a chip's map on demand", async () => {
    const data = await loadChipData("lagos");
    expect(data.qubits).toBe(7);
    await expect(loadChipData("../engine")).rejects.toThrow();
  });
});

describe("chip helpers", () => {
  it("spots operations this version can't fit", () => {
    expect(unsupportedReason(bell)).toBeNull();
    expect(unsupportedReason([...bell, op("M", 0, 2), op("M", 1, 2)])).toBeNull();
    expect(unsupportedReason([op("RESET", 0, 0)])).toMatch(/RESET/);
    expect(unsupportedReason([op("M", 0, 0), op("X", 1, 1, { condition: { qubit: 0, value: 1 } })])).toMatch(/conditioned/);
    expect(unsupportedReason([op("M", 0, 0), op("X", 0, 1)])).toMatch(/mid-circuit/);
  });

  it("changes the signature when the circuit changes, not when only ids do", () => {
    const base = circuitSignature(2, bell);
    expect(circuitSignature(2, bell.map((o) => ({ ...o, id: `${o.id}-copy` })))).toBe(base);
    expect(circuitSignature(3, bell)).not.toBe(base);
    expect(circuitSignature(2, [...bell, op("Z", 0, 3)])).not.toBe(base);
  });

  it("explains the numbers in one sentence", () => {
    expect(describeChange(fit, manila, bell)).toMatch(/no SWAPs were needed/);
    const ring = [op("X", 1, 0, { controls: [0] }), op("X", 3, 1, { controls: [0] })];
    const routed: ChipFit = {
      ...fit,
      layout: [
        { qubit: 0, start: 0, end: 1 },
        { qubit: 1, start: 1, end: 0 },
        { qubit: 2, start: 2, end: 2 },
        { qubit: 3, start: 3, end: 3 },
      ],
      routingQubits: [4],
      swaps: 2,
      after: { depth: 12, twoQubitGates: 7, gates: 14 },
    };
    const sentence = describeChange(routed, manila, ring);
    expect(sentence).toMatch(/q0 and q3 aren't neighbours on this chip, so 2 SWAPs were added, adding 6 two-qubit gates\. Each one adds more chances for error\./);
    expect(sentence).toMatch(/passes through chip qubit 4/);
    expect(interactingPairs([op("X", 2, 0, { controls: [0, 1] })])).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
  });

  it("describes the map in words", () => {
    const text = mapSummary(manila, fit);
    expect(text).toMatch(/IBM Manila has 5 qubits and 4 working connections/);
    expect(text).toMatch(/q0 on chip qubit 0 and q1 on chip qubit 1/);
    expect(text).toMatch(/connections 0–1/);
  });

  it("writes Qiskit code with the matching Fake class", () => {
    const code = chipQiskitCode(manila, 2, [...bell, op("M", 0, 2)], 1000);
    expect(code).toMatch(/from qiskit_ibm_runtime\.fake_provider import FakeManilaV2/);
    expect(code).toMatch(/qc\.h\(0\)\nqc\.cx\(0, 1\)\nqc\.measure_all\(\)/);
    expect(code).not.toMatch(/qc\.measure\(0/);
    expect(code).toMatch(/seed_transpiler=11/);
    expect(code).toMatch(/shots=1000/);
  });

  it("checks the service's answer shape", () => {
    expect(isChipViewResult(serviceResult)).toBe(true);
    expect(isChipViewResult({ ...serviceResult, run: null, runSkipped: "Too many shots." })).toBe(true);
    expect(isChipViewResult({ ...serviceResult, fit: { ...fit, swaps: -1 } })).toBe(false);
    expect(isChipViewResult({ ...serviceResult, run: { ...serviceResult.run, match: 140 } })).toBe(false);
    expect(isChipViewResult({ ...serviceResult, run: { ...serviceResult.run, counts: { "0x": 1 } } })).toBe(false);
  });

  it("tells the AI tutor about the last fit", () => {
    const state: ChipViewState = { chipId: "manila", result: serviceResult, signature: "a", error: null };
    expect(chipTutorContext(EMPTY_CHIP_VIEW, null)).toBeNull();
    expect(chipTutorContext(state, "a")).toMatchObject({
      chip: "IBM Manila",
      outOfDate: false,
      swapsAdded: 0,
      depth: { everyQubitConnected: 4, onTheChip: 4 },
      matchWithPerfectResultPercent: 95,
    });
    expect(chipTutorContext(state, "b")?.outOfDate).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Panel states                                                        */
/* ------------------------------------------------------------------ */

function doc(qubits: number, ops: PrimitiveOp[]): CircuitDocument {
  return { version: 2, qubits, columns: 8, ops, blocks: [], params: {}, noise: null } as unknown as CircuitDocument;
}

function panel(props: { qubits?: number; flat: PrimitiveOp[]; state?: ChipViewState; chipId?: string }) {
  const qubits = props.qubits ?? 2;
  return renderToStaticMarkup(
    createElement(ChipPanelView, {
      doc: doc(qubits, props.flat),
      flat: props.flat,
      valid: true,
      shots: 1000,
      chipId: props.chipId ?? "manila",
      chip: manila,
      state: props.state ?? EMPTY_CHIP_VIEW,
      busy: null,
      onPickChip: () => undefined,
      onFit: () => undefined,
      onRun: () => undefined,
    }),
  );
}

describe("Real chip panel", () => {
  it("shows the empty state", () => {
    const html = panel({ flat: [] });
    expect(html).toContain('data-state="empty"');
    expect(html).toMatch(/Your circuit is empty/);
    expect(html).toMatch(/Simulated with saved IBM data for IBM Manila/);
    expect(html).toMatch(/not a live hardware run/);
  });

  it("shows the too-big state and offers a chip that fits", () => {
    const flat = Array.from({ length: 8 }, (_, q) => op("H", q, 0));
    const html = panel({ qubits: 8, flat });
    expect(html).toContain('data-state="too-big"');
    expect(html).toMatch(/has only 5 working qubits/);
    expect(html).toMatch(/Use IBM Guadalupe/);
  });

  it("marks a fit out of date after the circuit changes", () => {
    const state: ChipViewState = { chipId: "manila", result: serviceResult, signature: circuitSignature(2, bell), error: null };
    expect(panel({ flat: bell, state })).not.toContain('data-state="out-of-date"');
    const edited = [...bell, op("Z", 1, 3)];
    const html = panel({ flat: edited, state });
    expect(html).toContain('data-state="out-of-date"');
    expect(html).toMatch(/Fit again/);
    expect(html).toMatch(/What changed/);
  });

  it("shows a busy service with a way to try again", () => {
    const state: ChipViewState = { ...EMPTY_CHIP_VIEW, error: { message: "The real-chip simulator is busy right now.", code: "busy" } };
    const html = panel({ flat: bell, state });
    expect(html).toContain('data-state="busy"');
    expect(html).toMatch(/Try again/);
  });

  it("asks signed-out visitors to sign in, and says when the service is too old", () => {
    let html = panel({ flat: bell, state: { ...EMPTY_CHIP_VIEW, error: { message: "Sign in", code: "signed-out" } } });
    expect(html).toContain('data-state="signed-out"');
    expect(html).toMatch(/\/login\?next=%2Fquantum-lab/);
    html = panel({ flat: bell, state: { ...EMPTY_CHIP_VIEW, error: { message: "Not available yet. Please try again later.", code: "not-available" } } });
    expect(html).toMatch(/Not available yet\. Please try again later\./);
  });

  it("explains unsupported operations", () => {
    const html = panel({ flat: [op("H", 0, 0), op("RESET", 0, 1)] });
    expect(html).toContain('data-state="unsupported"');
  });

  it("shows the fit, the run and the Qiskit code", () => {
    const state: ChipViewState = { chipId: "manila", result: serviceResult, signature: circuitSignature(2, bell), error: null };
    const html = panel({ flat: bell, state });
    expect(html).toMatch(/Every qubit connected/);
    expect(html).toMatch(/95\.0%/);
    expect(html).toMatch(/FakeManilaV2/);
    expect(html).toMatch(/q0/);
  });
});
