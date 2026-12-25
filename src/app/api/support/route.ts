import { ApiFailure, limitRate, readBody, textField, unwrap, withUser } from "@/lib/api-route";
import { queueAdminAlert } from "@/lib/admin-alerts";
import { broadcastNotification } from "@/lib/notifications/notify";
import { SUPPORT_CATEGORIES } from "@/lib/support";

export const dynamic = "force-dynamic";

// Also for people who can't use the rest of the platform.
// Reaching support works for any age and during maintenance.
const OPEN = { allowAnyAge: true, allowDuringMaintenance: true };

export async function GET() {
  return withUser("SUPPORT", async ({ admin, user }) => ({
    tickets: unwrap(
      await admin.from("support_tickets").select("id, subject, status, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(100),
    ),
  }), OPEN);
}

// POST { subject, category, message }
export async function POST(request: Request) {
  return withUser("SUPPORT", async (context) => {
    const { admin, user } = context;
    const body = await readBody(request);
    const subject = textField(body.subject, "Subject", 160);
    const message = textField(body.message, "Message", 4000);
    if (!SUPPORT_CATEGORIES.some(([id]) => id === body.category)) throw new ApiFailure("Choose a topic.", 400);
    await limitRate(context, "support_ticket", 5, 86400);

    const ticket = unwrap(
      await admin.from("support_tickets").insert({ user_id: user.id, subject, category: body.category }).select("id").single(),
    )!;
    const { error } = await admin.from("support_messages").insert({ ticket_id: ticket.id, from_staff: false, body: message });
    if (error) {
      await admin.from("support_tickets").delete().eq("id", ticket.id);
      throw error;
    }
    // The acknowledgement the law asks for.
    await admin.from("support_messages").insert({
      ticket_id: ticket.id,
      from_staff: true,
      body: `We received your request. Its number is ${ticket.id.slice(0, 8).toUpperCase()}. This is an automatic message; a person will answer here.`,
    });
    await broadcastNotification({ audience: "admins", type: "system", title: "New support request", message: subject, href: "/admin/support" })
      .catch((failure) => console.error("[SUPPORT]", failure));
    queueAdminAlert("support", { title: "New support request", body: `${subject}\n\n${message}`, from: user.email, url: `/support/${ticket.id}` });
    return { id: ticket.id };
  }, OPEN);
}
