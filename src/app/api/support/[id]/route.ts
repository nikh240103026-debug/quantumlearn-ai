import { ApiFailure, idField, limitRate, readBody, textField, unwrap, withUser, type ApiContext } from "@/lib/api-route";
import { queueAdminAlert } from "@/lib/admin-alerts";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
// Reaching support works for any age and during maintenance.
const OPEN = { allowAnyAge: true, allowDuringMaintenance: true };

async function myTicket({ admin, user }: ApiContext, { params }: Context) {
  const ticket = unwrap(
    await admin.from("support_tickets").select("id, subject, status").eq("id", idField((await params).id)).eq("user_id", user.id).maybeSingle(),
  );
  if (!ticket) throw new ApiFailure("Request not found.", 404);
  return ticket;
}

export async function GET(_request: Request, params: Context) {
  return withUser("SUPPORT_TICKET", async (context) => {
    const ticket = await myTicket(context, params);
    const messages = unwrap(
      await context.admin.from("support_messages").select("id, from_staff, body, created_at").eq("ticket_id", ticket.id).order("created_at").limit(500),
    );
    return { ...ticket, messages };
  }, OPEN);
}

// POST { message } replies and reopens. POST { close: true } closes.
export async function POST(request: Request, params: Context) {
  return withUser("SUPPORT_TICKET", async (context) => {
    const { admin } = context;
    const ticket = await myTicket(context, params);
    const body = await readBody(request);
    if (body.close !== true) {
      const message = textField(body.message, "Message", 4000);
      await limitRate(context, "support_reply", 20, 3600);
      unwrap(await admin.from("support_messages").insert({ ticket_id: ticket.id, from_staff: false, body: message }));
      queueAdminAlert("support", { title: "Learner replied to a support request", body: message, from: context.user.email, url: `/support/${ticket.id}` });
    }
    unwrap(
      await admin
        .from("support_tickets")
        .update({ status: body.close === true ? "closed" : "open", updated_at: new Date().toISOString() })
        .eq("id", ticket.id),
    );
  }, OPEN);
}
