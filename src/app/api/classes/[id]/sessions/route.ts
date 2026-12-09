import { ApiFailure, httpsField, idField, limitRate, readBody, textField, unwrap, wholeNumber, withUser, type ApiContext } from "@/lib/api-route";
import { getOwnClass } from "@/lib/classes";
import { isMeetingHost } from "@/lib/live-classes";
import { notify } from "@/lib/notifications/notify";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const YEAR = 366 * 24 * 3600 * 1000;

async function memberIds({ admin }: ApiContext, classId: string): Promise<string[]> {
  return (unwrap(await admin.from("class_members").select("user_id").eq("class_id", classId).limit(500)) ?? []).map((m) => m.user_id);
}

async function tellMembers(context: ApiContext, classId: string, title: string, message: string) {
  const ids = await memberIds(context, classId);
  for (let i = 0; i < ids.length; i += 20) {
    await Promise.all(ids.slice(i, i + 20).map((userId) => notify({ userId, type: "system", title, message, href: "/classes" })));
  }
}

// GET: the teacher's list, with who came.
export async function GET(_request: Request, { params }: Context) {
  return withUser("CLASS_SESSIONS", async (context) => {
    const { admin } = context;
    const group = await getOwnClass(context, idField((await params).id));
    const sessions =
      unwrap(await admin.from("class_sessions").select("id, title, starts_at, minutes, meeting_url, recording_url").eq("class_id", group.id).order("starts_at", { ascending: false }).limit(100)) ?? [];
    return {
      sessions: await Promise.all(
        sessions.map(async (session) => ({
          ...session,
          attended: (unwrap(await admin.from("class_attendance").select("user_id").eq("session_id", session.id).limit(500)) ?? []).map((a) => a.user_id),
        })),
      ),
    };
  }, { allowDuringMaintenance: true });
}

// POST { title, startsAt, minutes, url }: schedule a live class.
export async function POST(request: Request, { params }: Context) {
  return withUser("CLASS_SESSIONS", async (context) => {
    const group = await getOwnClass(context, idField((await params).id));
    const body = await readBody(request);
    const start = typeof body.startsAt === "string" ? Date.parse(body.startsAt) : NaN;
    if (!(start > Date.now() && start < Date.now() + YEAR)) throw new ApiFailure("Choose a time in the next year.", 400);
    const url = httpsField(body.url, "Meeting link");
    if (!isMeetingHost(url.hostname)) throw new ApiFailure("Use a Google Meet, Zoom, Teams, Webex or Jitsi link.", 400);
    const title = textField(body.title, "Title", 120);
    const minutes = wholeNumber(body.minutes, "Minutes", 10, 480);
    await limitRate(context, "class_session", 20, 86400);

    unwrap(
      await context.admin.from("class_sessions").insert({
        class_id: group.id, title, minutes, starts_at: new Date(start).toISOString(), meeting_url: url.href,
      }),
    );
    await tellMembers(context, group.id, "New live class", `${title} in ${group.name}`);
  });
}

// PATCH { sessionId, recordingUrl }
export async function PATCH(request: Request, { params }: Context) {
  return withUser("CLASS_SESSIONS", async (context) => {
    const group = await getOwnClass(context, idField((await params).id));
    const body = await readBody(request);
    unwrap(
      await context.admin
        .from("class_sessions")
        .update({ recording_url: body.recordingUrl ? httpsField(body.recordingUrl, "Recording link").href : null })
        .eq("id", idField(body.sessionId))
        .eq("class_id", group.id),
    );
  });
}

// DELETE ?session=id: cancel.
export async function DELETE(request: Request, { params }: Context) {
  return withUser("CLASS_SESSIONS", async (context) => {
    const group = await getOwnClass(context, idField((await params).id));
    const removed = unwrap(
      await context.admin
        .from("class_sessions")
        .delete()
        .eq("id", idField(new URL(request.url).searchParams.get("session")))
        .eq("class_id", group.id)
        .select("title, starts_at"),
    );
    const session = removed?.[0];
    if (!session) throw new ApiFailure("Live class not found.", 404);
    if (Date.parse(session.starts_at) > Date.now()) {
      await tellMembers(context, group.id, "Live class cancelled", `${session.title} in ${group.name}`);
    }
  });
}
