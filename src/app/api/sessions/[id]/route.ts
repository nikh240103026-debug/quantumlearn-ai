import { NextResponse } from "next/server";

import { ApiFailure, idField, unwrap, withUser, type ApiContext } from "@/lib/api-route";
import { sessionCalendar, sessionPhase } from "@/lib/live-classes";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function mySession({ admin, user }: ApiContext, { params }: Context) {
  const session = unwrap(
    await admin.from("class_sessions").select("id, class_id, title, starts_at, minutes, meeting_url").eq("id", idField((await params).id)).maybeSingle(),
  );
  const member = session && unwrap(
    await admin.from("class_members").select("user_id").eq("class_id", session.class_id).eq("user_id", user.id).maybeSingle(),
  );
  if (!session || !member) throw new ApiFailure("Live class not found.", 404);
  return session;
}

// GET: a calendar file.
export async function GET(_request: Request, params: Context) {
  return withUser("SESSION_CALENDAR", async (context) => {
    const session = await mySession(context, params);
    return new NextResponse(sessionCalendar(session, `${site.url}/classes`), {
      headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="class.ics"', "Cache-Control": "private, no-store" },
    });
  }, { allowDuringMaintenance: true });
}

// POST: join. The meeting link is given only while the class is open.
export async function POST(_request: Request, params: Context) {
  return withUser("SESSION_JOIN", async (context) => {
    const session = await mySession(context, params);
    if (sessionPhase(session.starts_at, session.minutes) !== "open") {
      throw new ApiFailure("You can join from 15 minutes before the class starts.", 403);
    }
    unwrap(
      await context.admin
        .from("class_attendance")
        .upsert({ session_id: session.id, user_id: context.user.id }, { onConflict: "session_id,user_id", ignoreDuplicates: true }),
    );
    return { url: session.meeting_url };
  });
}
