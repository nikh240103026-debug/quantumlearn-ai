import {
  NextResponse,
} from "next/server";

import {
  createSupabaseServerClient,
} from "@/lib/supabase-server";

import {
  featurePause,
  maintenancePause,
} from "@/lib/maintenance";

import {
  isQuantumBackend,
} from "@/lib/quantum/backends";

import {
  runPythonQuantumBackend,
} from "@/lib/quantum/backends/python-runner";

import type {
  BackendExecutionRequest,
} from "@/lib/quantum/backends/types";

import {
  validateWireCircuit,
} from "@/lib/quantum/wire";

export const dynamic =
  "force-dynamic";

export const runtime =
  "nodejs";

// The sleeping engine can need two minutes to start.
export const maxDuration = 180;

export async function POST(
  request: Request,
) {
  try {
    /*
     * ================================================================
     * AUTHENTICATION
     * ================================================================
     *
     * Quantum backend execution consumes server-side resources.
     * Anonymous users must not be allowed to execute circuits.
     */
    const supabase =
      await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (
      authError ||
      !user
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    // Admin switch (/admin/settings) and maintenance mode. The in-browser
    // simulator doesn't come here, so it keeps working.
    const paused =
      (await featurePause("quantumLabEnabled")) ??
      (await maintenancePause(user.id));

    if (paused) {
      return paused;
    }

    /*
     * ================================================================
     * REQUEST PARSING
     * ================================================================
     */
    const body =
      (await request.json()) as Partial<BackendExecutionRequest>;

    const backend =
      body.backend;

    if (
      !isQuantumBackend(
        backend,
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid quantum backend.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * ================================================================
     * BASIC RESOURCE LIMITS
     * ================================================================
     */
    const qubits =
      Number(
        body.qubits,
      );

    const shots =
      Number(
        body.shots ?? 1024,
      );

    const rawCircuit =
      body.circuit;

    if (
      !Number.isInteger(
        shots,
      ) ||
      shots < 1 ||
      shots > 100000
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Shots must be between 1 and 100000.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * The request body is untrusted. Validate every operation, the
     * qubit count and the noise model before calling the backend.
     */
    const validation =
      validateWireCircuit(
        rawCircuit,
        qubits,
        body.noise,
      );

    if (!validation.ok) {
      return NextResponse.json(
        {
          success: false,
          error: validation.error,
        },
        {
          status: 400,
        },
      );
    }

    if (
      validation.noise &&
      backend === "qbraid"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "qBraid's cloud simulator can't model noise. Use the QuantumLearn Simulator, Qiskit Aer, Cirq or PennyLane.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * ================================================================
     * LOCAL BACKEND
     * ================================================================
     *
     * Local simulation is intentionally handled by the browser.
     */
    if (
      backend === "local"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Local simulation is handled by the browser simulator.",
        },
        {
          status: 400,
        },
      );
    }

    /*
     * ================================================================
     * QUANTUM BACKEND EXECUTION
     * ================================================================
     *
     * validateWireCircuit() has checked every operation, so the
     * normalised circuit can be passed to the Python service.
     */
    const quantumRequest: BackendExecutionRequest =
      {
        backend,
        qubits,
        shots,
        circuit:
          validation.circuit,
        noise:
          validation.noise,
      };

    const result =
      await runPythonQuantumBackend(
        quantumRequest,
      );

    return NextResponse.json(
      result,
      {
        status: 200,
      },
    );
  } catch (error) {
    console.error(
      "Quantum backend execution error:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Quantum backend execution failed.",
      },
      {
        status: 500,
      },
    );
  }
}