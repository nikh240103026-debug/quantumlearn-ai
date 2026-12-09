import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, idField, readBody, textField, unwrap, withAdmin } from "@/lib/api-route";
import { notify } from "@/lib/notifications/notify";

export const dynamic = "force-dynamic";

const STATUSES = ["open", "answered", "closed"] as const;

// GET ?status: the queue, longest wait first (with counts per status).
// GET ?id: one request with its conversation.
export async function GET(request: Request) {
  return withAdmin("ADMIN_SUPPORT", async ({ adminSupabase: db }) => {
    const query = new URL(request.url).searchParams;

    if (query.has("id")) {
      const ticket = unwrap(await db.from("support_tickets").select("*").eq("id", idField(query.get("id"))).maybeSingle());
      if (!ticket) throw new ApiFailure("Request not found.", 404);
      const [messages, profile, account, others] = await Promise.all([
        db.from("support_messages").select("id, from_staff, body, created_at").eq("ticket_id", ticket.id).order("created_at").limit(500),
        db.from("profiles").select("full_name, username, role, created_at").eq("id", ticket.user_id).maybeSingle(),
        db.auth.admin.getUserById(ticket.user_id),
        db.from("support_tickets").select("id", { count: "exact", head: true }).eq("user_id", ticket.user_id),
      ]);
      const person = unwrap(profile);
      return {
        ...ticket,
        name: person?.full_name || person?.username || "Learner",
        email: account.data.user?.email ?? null,
        role: person?.role ?? null,
        memberSince: person?.created_at ?? null,
        ticketCount: others.count ?? 1,
        messages: unwrap(messages),
      };
    }

    const status = query.get("status") ?? "open";
    if (!(STATUSES as readonly string[]).includes(status)) throw new ApiFailure("Invalid status.", 400);
    const search = (query.get("search") ?? "").trim().replace(/[%_,()*\\:"]/g, " ").slice(0, 100);

    let list = db
      .from("support_tickets")
      .select("id, user_id, subject, category, status, created_at, updated_at")
      .eq("status", status)
      .order("updated_at", { ascending: status === "open" })
      .limit(200);
    if (search) list = list.ilike("subject", `%${search}%`);

    const [tickets, ...counts] = await Promise.all([
      list,
      ...STATUSES.map((s) => db.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", s)),
    ]);
    const rows = unwrap(tickets) ?? [];
    const ids = [...new Set(rows.map((t) => t.user_id).filter(Boolean))];
    const people = ids.length ? unwrap(await db.from("profiles").select("id, full_name, username").in("id", ids)) ?? [] : [];
    const names = new Map(people.map((p) => [p.id, p.full_name || p.username || "Learner"]));

    return {
      tickets: rows.map((t) => ({ ...t, name: names.get(t.user_id) ?? "Learner" })),
      counts: Object.fromEntries(STATUSES.map((s, i) => [s, counts[i].count ?? 0])),
    };
  });
}

// POST { id, message } answers. POST { id, close: true } closes. POST { id, reopen: true } reopens.
export async function POST(request: Request) {
  return withAdmin("ADMIN_SUPPORT", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const ticket = unwrap(await db.from("support_tickets").select("id, user_id, subject, status").eq("id", idField(body.id)).maybeSingle());
    if (!ticket) throw new ApiFailure("Request not found.", 404);

    const closing = body.close === true;
    const reopening = body.reopen === true;
    const nextStatus = closing ? "closed" : reopening ? "open" : "answered";
    let message: string | null = null;

    if (!closing && !reopening) {
      message = textField(body.message, "Message", 4000);
      unwrap(await db.from("support_messages").insert({ ticket_id: ticket.id, from_staff: true, body: message }));
    }
    unwrap(await db.from("support_tickets").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", ticket.id));

    if (message) {
      await notify({ userId: ticket.user_id, type: "system", title: "Support answered", message: ticket.subject, href: `/support/${ticket.id}` });
    }

    await writeAdminAuditLog({
      supabase,
      action: closing ? "support.closed" : reopening ? "support.reopened" : "support.answered",
      resourceType: "support_ticket",
      resourceId: ticket.id,
      previousData: { status: ticket.status },
      newData: { status: nextStatus },
      metadata: message ? { length: message.length } : {},
    });

    return { status: nextStatus };
  });
}
