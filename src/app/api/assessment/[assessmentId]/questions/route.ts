import { NextRequest, NextResponse } from "next/server";

import { getAssessmentById } from "@/lib/assessment/assessmentService";
import { finalTestLimitMessage } from "@/lib/assessment/attemptLimit";
import { currentPaper } from "@/lib/assessment/draw";
import { createSupabaseServerClient } from "@/lib/supabase-server";

interface RouteParams {
  params: Promise<{
    assessmentId: string;
  }>;
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { assessmentId } = await params;

    // Say so before the test starts, not after the learner has finished it.
    let userId: string | null = null;

    if (getAssessmentById(assessmentId)?.finalForCourse) {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      userId = user?.id ?? null;

      const refusal = user
        ? await finalTestLimitMessage(user.id, assessmentId)
        : "Please sign in to take the final test.";

      if (refusal) {
        return NextResponse.json(
          { success: false, message: refusal, error: refusal },
          { status: user ? 429 : 401 },
        );
      }
    }

    const questions = await currentPaper(userId, assessmentId);

    if (questions.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "No questions found for this assessment.",
        },
        { status: 404 }
      );
    }

    const sanitizedQuestions = questions.map(
      ({ correctAnswer, explanation, ...question }) => question
    );

    return NextResponse.json(
      {
        success: true,
        totalQuestions: sanitizedQuestions.length,
        data: sanitizedQuestions,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Assessment Questions API Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error.",
      },
      { status: 500 }
    );
  }
}