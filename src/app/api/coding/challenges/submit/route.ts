import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { maintenancePause } from "@/lib/maintenance";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_CODE_LENGTH = 50_000;
// Long enough for the sleeping service to start (about 70 seconds).
const REQUEST_TIMEOUT_MS = 120_000;

type Difficulty = "Beginner" | "Intermediate" | "Advanced";

type ChallengeDefinition = {
  id: string;
  points: number;
  difficulty: Difficulty;
  topic: string;
  expected: string;
  requiredPatterns: RegExp[];
};

type QuantumExecutionResponse = {
  success?: boolean;
  output?: string;
  error?: string;
  executionTime?: number;
  detail?: string;
};

const CHALLENGES: ChallengeDefinition[] = [
  {
    id: "create-qubit",
    points: 10,
    difficulty: "Beginner",
    topic: "Quantum Circuit",
    expected: "Circuit created with exactly 1 qubit.",
    requiredPatterns: [/QuantumCircuit\s*\(\s*1\s*\)/i],
  },

  {
    id: "apply-x",
    points: 15,
    difficulty: "Beginner",
    topic: "Quantum Gates",
    expected: "Pauli-X gate applied to qubit 0.",
    requiredPatterns: [
      /QuantumCircuit\s*\(\s*1\s*\)/i,
      /\.x\s*\(\s*0\s*\)/i,
    ],
  },

  {
    id: "superposition",
    points: 20,
    difficulty: "Beginner",
    topic: "Superposition",
    expected: "Hadamard gate applied to qubit 0.",
    requiredPatterns: [
      /QuantumCircuit\s*\(\s*1\s*\)/i,
      /\.h\s*\(\s*0\s*\)/i,
    ],
  },

  {
    id: "bell-state",
    points: 30,
    difficulty: "Intermediate",
    topic: "Entanglement",
    expected: "Bell-state circuit created using H and CNOT.",
    requiredPatterns: [
      /QuantumCircuit\s*\(\s*2\s*\)/i,
      /\.h\s*\(\s*0\s*\)/i,
      /\.cx\s*\(\s*0\s*,\s*1\s*\)/i,
    ],
  },

  {
    id: "measurement",
    points: 35,
    difficulty: "Intermediate",
    topic: "Measurement",
    expected: "Qubit measured into classical bit 0.",
    requiredPatterns: [
      /QuantumCircuit\s*\(\s*1\s*,\s*1\s*\)/i,
      /\.h\s*\(\s*0\s*\)/i,
      /\.measure\s*\(\s*0\s*,\s*0\s*\)/i,
    ],
  },
];

function findChallenge(
  id: unknown,
): ChallengeDefinition | null {
  if (typeof id !== "string") {
    return null;
  }

  const challenge = CHALLENGES.find(
    (item) => item.id === id,
  );

  return challenge ?? null;
}

function validateCode(code: string): string | null {
  if (!code.trim()) {
    return "No code was provided.";
  }

  if (code.length > MAX_CODE_LENGTH) {
    return `Code is too large. Maximum allowed size is ${MAX_CODE_LENGTH} characters.`;
  }

  return null;
}

/*
 * Remove Python comments and string literals so required operations
 * can't be "satisfied" by text in a comment or a string.
 */
function stripCommentsAndStrings(code: string): string {
  return code
    .replace(/("""|''')[\s\S]*?\1/g, "")
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, "\"\"")
    .replace(/#.*$/gm, "");
}

async function recordChallengeCompletion(
  supabase: Awaited<
    ReturnType<typeof createSupabaseServerClient>
  >,
  userId: string,
  challenge: ChallengeDefinition,
) {
  try {
    const { data: existing, error: lookupError } =
      await supabase
        .from("ai_activity")
        .select("id")
        .eq("user_id", userId)
        .eq("activity_type", "coding_challenge_completed")
        .eq("metadata->>challenge_id", challenge.id)
        .limit(1);

    if (lookupError) {
      console.error(
        "Challenge completion lookup error:",
        lookupError,
      );
      return;
    }

    // Points are awarded once per challenge.
    if (existing && existing.length > 0) {
      return;
    }

    const { error: insertError } = await supabase
      .from("ai_activity")
      .insert({
        user_id: userId,
        activity_type: "coding_challenge_completed",
        source_page: "/coding/challenges",
        topic: challenge.topic,
        description: `Completed coding challenge "${challenge.id}".`,
        metadata: {
          challenge_id: challenge.id,
          points: challenge.points,
          difficulty: challenge.difficulty,
        },
      });

    if (insertError) {
      console.error(
        "Challenge completion insert error:",
        insertError,
      );
    }
  } catch (error) {
    // Recording progress must never break grading.
    console.error(
      "Challenge completion recording failed:",
      error,
    );
  }
}

function gradeChallenge(
  challenge: ChallengeDefinition,
  code: string,
  output: string,
) {
  const codeWithoutComments =
    stripCommentsAndStrings(code);

  const missingPatterns = challenge.requiredPatterns.filter(
    (pattern) => !pattern.test(codeWithoutComments),
  );

  const executionSucceeded = output.trim().length > 0;

  const passed =
    executionSucceeded && missingPatterns.length === 0;

  let feedback: string;

  if (passed) {
    feedback = challenge.expected;
  } else if (missingPatterns.length > 0) {
    feedback =
      "Your program executed, but the required quantum operations are not all present.";
  } else {
    feedback =
      "The program did not produce valid output.";
  }

  return {
    passed,
    missingRequirements: missingPatterns.length,
    feedback,
  };
}

export async function POST(request: NextRequest) {
  try {
    /*
     * ================================================================
     * SECURITY: REQUIRE AN AUTHENTICATED SUPABASE USER
     * ================================================================
     *
     * Challenge submission invokes the quantum execution service.
     * Anonymous requests must not be allowed to consume execution
     * resources through this endpoint.
     */
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        {
          success: false,
          error: "Authentication required.",
        },
        {
          status: 401,
        },
      );
    }

    const paused = await maintenancePause(user.id);
    if (paused) return paused;

    const body = await request.json();

    const challenge = findChallenge(body?.challengeId);

    if (!challenge) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid challenge.",
        },
        {
          status: 400,
        },
      );
    }

    const code =
      typeof body?.code === "string"
        ? body.code
        : "";

    const validationError = validateCode(code);

    if (validationError) {
      return NextResponse.json(
        {
          success: false,
          error: validationError,
        },
        {
          status: 400,
        },
      );
    }

    const quantumApiUrl =
      process.env.QUANTUM_API_URL;

    if (!quantumApiUrl) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Quantum execution service is not configured. Please check QUANTUM_API_URL.",
        },
        {
          status: 500,
        },
      );
    }

    const quantumApiKey =
      process.env.QUANTUM_API_KEY;

    const controller = new AbortController();

    const timeoutId = setTimeout(() => {
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      if (quantumApiKey) {
        headers["x-api-key"] = quantumApiKey;
      }

      const apiEndpoint =
        `${quantumApiUrl.replace(/\/+$/, "")}/execute-code`;

      const response = await fetch(apiEndpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          code,
        }),
        cache: "no-store",
        signal: controller.signal,
      });

      let execution: QuantumExecutionResponse | null = null;

      try {
        execution =
          (await response.json()) as QuantumExecutionResponse;
      } catch {
        execution = null;
      }

      const output = execution?.output ?? "";

      const executionError =
        execution?.error ??
        execution?.detail ??
        "";

      const executionTime =
        typeof execution?.executionTime === "number"
          ? execution.executionTime
          : 0;

      if (
        !response.ok ||
        execution?.success !== true
      ) {
        return NextResponse.json(
          {
            success: false,
            passed: false,
            challengeId: challenge.id,
            points: 0,
            maxPoints: challenge.points,
            output,
            error:
              executionError ||
              `Execution service failed with HTTP ${response.status}.`,
            executionTime,
          },
          {
            status: 200,
          },
        );
      }

      const grading = gradeChallenge(
        challenge,
        code,
        output,
      );

      /*
       * Record completion here, server-side, with the server's own
       * point value. /api/activity refuses client-sent completions,
       * so points can't be forged.
       */
      if (grading.passed) {
        await recordChallengeCompletion(
          supabase,
          user.id,
          challenge,
        );
      }

      return NextResponse.json(
        {
          success: true,
          passed: grading.passed,
          challengeId: challenge.id,
          points: grading.passed
            ? challenge.points
            : 0,
          maxPoints: challenge.points,
          feedback: grading.feedback,
          missingRequirements:
            grading.missingRequirements,
          output,
          error: executionError,
          executionTime,
        },
        {
          status: 200,
        },
      );
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        error.name === "AbortError"
      ) {
        return NextResponse.json(
          {
            success: false,
            passed: false,
            challengeId: challenge.id,
            points: 0,
            maxPoints: challenge.points,
            output: "",
            error:
              "The simulator is still starting. Please try again in a minute.",
            executionTime: REQUEST_TIMEOUT_MS,
          },
          {
            status: 200,
          },
        );
      }

      console.error(
        "Quantum API request failed:",
        error,
      );

      return NextResponse.json(
        {
          success: false,
          passed: false,
          challengeId: challenge.id,
          points: 0,
          maxPoints: challenge.points,
          output: "",
          error:
            error instanceof Error
              ? error.message
              : "Unable to connect to the quantum execution service.",
          executionTime: 0,
        },
        {
          status: 200,
        },
      );
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error: unknown) {
    console.error(
      "Coding challenge submission error:",
      error,
    );

    return NextResponse.json(
      {
        success: false,
        passed: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to grade challenge.",
      },
      {
        status: 500,
      },
    );
  }
}