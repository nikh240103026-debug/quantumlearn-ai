import { NextResponse } from "next/server";

import { adminErrorResponse, requireAdminApi } from "@/lib/admin";
import { ApiFailure, idField, readBody, unwrap } from "@/lib/api-route";
import { askGemini, TUTOR_MODEL } from "@/lib/gemini";
import { accuracyPrompt, accuracyQuestions, parseAnswer } from "@/lib/tutor-accuracy";
import { buildSystemInstruction } from "@/lib/tutor-prompt";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 4;

async function handle(run: (auth: Awaited<ReturnType<typeof requireAdminApi>>) => Promise<unknown>) {
  try {
    return NextResponse.json(await run(await requireAdminApi()));
  } catch (error) {
    if (error instanceof ApiFailure) return NextResponse.json({ error: error.message }, { status: error.status });
    return adminErrorResponse(error, "Unable to run the accuracy check.", "[TUTOR_ACCURACY]");
  }
}

// GET: the last runs, and the wrong answers of the newest one.
export async function GET() {
  return handle(async ({ adminSupabase }) => {
    const rows = unwrap(
      await adminSupabase
        .from("tutor_accuracy_results")
        .select("run_id, question_id, model, correct, reply, created_at")
        .order("created_at", { ascending: false })
        .limit(600),
    );
    const questions = new Map(accuracyQuestions().map((q) => [q.id, q]));
    const runs = new Map<string, { id: string; model: string; date: string; correct: number; total: number }>();
    for (const row of rows ?? []) {
      const run = runs.get(row.run_id) ?? { id: row.run_id, model: row.model, date: row.created_at, correct: 0, total: 0 };
      run.total += 1;
      run.correct += row.correct ? 1 : 0;
      runs.set(row.run_id, run);
    }
    const newest = [...runs.keys()][0];
    return {
      questions: questions.size,
      runs: [...runs.values()].slice(0, 5),
      wrong: (rows ?? [])
        .filter((row) => row.run_id === newest && !row.correct && questions.has(row.question_id))
        .map((row) => {
          const q = questions.get(row.question_id)!;
          return { id: q.id, question: q.question, expected: q.options.find((o) => o.id === q.correct)?.text, reply: row.reply };
        }),
    };
  });
}

// POST { runId, offset }: ask the tutor the next few questions.
export async function POST(request: Request) {
  return handle(async ({ adminSupabase }) => {
    const body = await readBody(request);
    const runId = idField(body.runId);
    const all = accuracyQuestions();
    const offset = Number(body.offset);
    if (!Number.isInteger(offset) || offset < 0 || offset >= all.length) throw new ApiFailure("Invalid request.", 400);

    const system = buildSystemInstruction(null, {});
    const rows = await Promise.all(
      all.slice(offset, offset + BATCH).map(async (question) => {
        const reply = await askGemini(accuracyPrompt(question), { system, temperature: 0.35 });
        return {
          run_id: runId,
          question_id: question.id,
          model: TUTOR_MODEL,
          correct: parseAnswer(reply) === question.correct,
          reply: reply.slice(0, 4000),
        };
      }),
    );
    unwrap(await adminSupabase.from("tutor_accuracy_results").upsert(rows));
    const next = offset + rows.length;
    return { next: next < all.length ? next : null, done: next, total: all.length };
  });
}
