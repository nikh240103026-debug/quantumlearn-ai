import { NextResponse } from "next/server";

import { limitRate, withUser } from "@/lib/api-route";
import { recordActivity } from "@/lib/account/load";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PAGE = 1000;
const MAX_ROWS = 20_000;

// [table, column holding the user's id]
const TABLES: [string, string][] = [
  ["profiles", "id"],
  ["account_settings", "user_id"],
  ["course_enrollments", "user_id"],
  ["user_progress", "user_id"],
  ["curriculum_topic_progress", "user_id"],
  ["learning_streaks", "user_id"],
  ["practice_results", "user_id"],
  ["assessment_attempts", "user_id"],
  ["certificates", "user_id"],
  ["lesson_notes", "user_id"],
  ["video_notes", "user_id"],
  ["flashcards", "user_id"],
  ["push_tokens", "user_id"],
  ["reminder_log", "user_id"],
  ["invite_codes", "user_id"],
  ["referrals", "referred_id"],
  ["leaderboard_members", "user_id"],
  ["lesson_quiz_results", "user_id"],
  ["course_reviews", "user_id"],
  ["course_projects", "user_id"],
  ["class_members", "user_id"],
  ["class_lab_results", "user_id"],
  ["role_requests", "user_id"],
  ["classes", "owner_id"],
  ["community_questions", "user_id"],
  ["community_answers", "user_id"],
  ["ai_conversations", "user_id"],
  ["ai_activity", "user_id"],
  ["quantum_lab_activity", "user_id"],
  ["quantum_lab_projects", "user_id"],
  ["quantum_lab_circuits", "user_id"],
  ["quantum_lab_challenge_progress", "user_id"],
  ["resource_saves", "user_id"],
  ["feedback", "user_id"],
  ["dashboard_notifications", "user_id"],
  ["security_events", "user_id"],
  ["guardian_consents", "user_id"],
  ["policy_notices", "user_id"],
  ["orders", "user_id"],
  ["organization_members", "user_id"],
  ["lti_links", "user_id"],
  ["support_tickets", "user_id"],
  ["class_attendance", "user_id"],
];

// GET: everything we hold about the signed-in user, as a JSON file.
export async function GET(request: Request) {
  return withUser("ACCOUNT_EXPORT", async (context) => {
    const { admin, user } = context;
    await limitRate(context, "account_export", 5, 86400);
    await recordActivity(context, request, "data_exported");

    const unavailable: string[] = [];

    async function load(table: string, column: string, values: string[]) {
      const rows: unknown[] = [];
      for (let from = 0; from < MAX_ROWS; from += PAGE) {
        const { data, error } = await admin
          .from(table)
          .select("*")
          .in(column, values)
          .range(from, from + PAGE - 1);
        if (error) {
          console.error("[ACCOUNT_EXPORT]", table, error.message);
          unavailable.push(table);
          return rows;
        }
        rows.push(...data);
        if (data.length < PAGE) return rows;
      }
      unavailable.push(`${table} (first ${MAX_ROWS} rows only)`);
      return rows;
    }

    const data: Record<string, unknown> = {};
    await Promise.all(
      TABLES.map(async ([table, column]) => {
        data[table] = await load(table, column, [user.id]);
      }),
    );

    const conversations = (data.ai_conversations as { id: string }[]).map((row) => row.id);
    const messages: unknown[] = [];
    for (let index = 0; index < conversations.length; index += 100) {
      messages.push(...(await load("ai_messages", "conversation_id", conversations.slice(index, index + 100))));
    }
    data.ai_messages = messages;

    const tickets = (data.support_tickets as { id: string }[]).map((row) => row.id);
    data.support_messages = [];
    for (let index = 0; index < tickets.length; index += 100) {
      (data.support_messages as unknown[]).push(...(await load("support_messages", "ticket_id", tickets.slice(index, index + 100))));
    }

    const file = {
      exported_at: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        created_at: user.created_at,
        details: user.user_metadata,
      },
      ...data,
      ...(unavailable.length && { could_not_include: unavailable }),
    };

    return new NextResponse(JSON.stringify(file, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="quantumlearn-data-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  }, { allowAnyAge: true, allowDuringMaintenance: true });
}
