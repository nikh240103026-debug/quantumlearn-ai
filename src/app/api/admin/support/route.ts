import { ApiFailure, idField, readBody, textField, unwrap, withAdmin } from "@/lib/api-route";
import { notify } from "@/lib/notifications/notify";

export const dynamic = "force-dynamic";

// GET ?status: the queue, longest wait first. GET ?id: one request.
export async function GET(request: Request) {
  return withAdmin("ADMIN_SUPPORT", async ({ adminSupabase: db }) => {
    const query = new URL(request.url).searchParams;

    if (query.has("id")) {
      const ticket = unwrap(await db.from("support_tickets").select("*").eq("id", idField(query.get("id"))).maybeSingle());
      if (!ticket) throw new ApiFailure("Request not found.", 404);
      const [messages, profile] = await Promise.all([
        db.from("support_messages").select("id, from_staff, body, created_at").eq("ticket_id", ticket.id).order("created_at").limit(500),
        db.from("profiles").select("full_name").eq("id", ticket.user_id).maybeSingle(),
      ]);
      return { ...ticket, name: unwrap(profile)?.full_name || "Learner", messages: unwrap(messages) };
    }

    const status = query.get("status") ?? "open";
    if (!["open", "answered", "closed"].includes(status)) throw new ApiFailure("Invalid status.", 400);
    return {
      tickets: unwrap(
        await db.from("support_tickets").select("id, subject, category, status, updated_at").eq("status", status).order("updated_at", { ascending: status === "open" }).limit(200),
      ),
    };
  });
}

// POST { id, message } answers. POST { id, close: true } closes.
export async function POST(request: Request) {
  return withAdmin("ADMIN_SUPPORT", async ({ adminSupabase: db }) => {
    const body = await readBody(request);
    const ticket = unwrap(await db.from("support_tickets").select("id, user_id, subject").eq("id", idField(body.id)).maybeSingle());
    if (!ticket) throw new ApiFailure("Request not found.", 404);

    const closing = body.close === true;
    if (!closing) {
      unwrap(await db.from("support_messages").insert({ ticket_id: ticket.id, from_staff: true, body: textField(body.message, "Message", 4000) }));
    }
    unwrap(
      await db.from("support_tickets").update({ status: closing ? "closed" : "answered", updated_at: new Date().toISOString() }).eq("id", ticket.id),
    );
    if (!closing) {
      await notify({ userId: ticket.user_id, type: "system", title: "Support answered", message: ticket.subject, href: `/support/${ticket.id}` });
    }
  });
}
