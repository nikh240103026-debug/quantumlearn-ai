import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { featurePause, maintenancePause } from "@/lib/maintenance";
import { getChip, isChipId, workingQubits } from "@/lib/quantum/chips";
import { ChipViewFailure, runChipView } from "@/lib/quantum/backends/chip-runner";
import { validateWireCircuit } from "@/lib/quantum/wire";

/*
 * The Quantum Lab's "Real chip" tab: fit a circuit onto a saved IBM chip
 * map and, if asked, simulate it with that chip's error rates (Python
 * service, POST /chip-view). Simulated with data from real chips: nothing
 * runs on real hardware. Built like /api/quantum-lab/execute.
 */

export const dynamic = "force-dynamic";

export const runtime = "nodejs";

// The sleeping engine can need two minutes to start.
export const maxDuration = 180;

function problem(error: string, status: number, code?: string) {
  return NextResponse.json({ success: false, error, ...(code ? { code } : {}) }, { status });
}

export async function POST(request: Request) {
  try {
    // Fitting and running use server resources: sign-in required.
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) return problem("Authentication required.", 401);

    // Same switches as server runs: /admin/settings and maintenance mode.
    const paused = (await featurePause("quantumLabEnabled")) ?? (await maintenancePause(user.id));
    if (paused) return paused;

    let body: Record<string, unknown>;
    try {
      const parsed = await request.json();
      body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return problem("Invalid request.", 400);
    }

    // Looked up in the list of chip files, never used as a path.
    if (!isChipId(body.chip)) return problem("Unknown chip. Pick one of the chips in the list.", 400);
    const chip = getChip(body.chip)!;

    const qubits = Number(body.qubits);
    const shots = Number(body.shots ?? 4096);
    const run = body.run ?? false;

    if (!Number.isInteger(shots) || shots < 1 || shots > 100000) return problem("Shots must be between 1 and 100000.", 400);
    if (typeof run !== "boolean") return problem("Invalid request.", 400);

    // The body is untrusted: check every operation and the qubit count.
    const validation = validateWireCircuit(body.circuit, qubits, null);
    if (!validation.ok) return problem(validation.error, 400);

    if (!validation.circuit.some((op) => op.gate !== "M" && op.gate !== "BARRIER")) {
      return problem("The circuit is empty. Add some gates first.", 400, "empty");
    }

    if (qubits > workingQubits(chip)) {
      return problem(
        `This circuit has ${qubits} qubits, but ${chip.name} has only ${workingQubits(chip)} working qubits. Pick a bigger chip.`,
        400,
        "too-big",
      );
    }

    const result = await runChipView({ chip: chip.id, qubits, shots, circuit: validation.circuit, run });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof ChipViewFailure) return problem(error.message, error.status, error.code);

    console.error("Chip view error:", error);
    return problem("The real-chip view failed. Please try again.", 500);
  }
}
