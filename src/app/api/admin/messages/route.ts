import { displayName } from "@/components/admin/users/types";
import { writeAdminAuditLog } from "@/lib/admin";
import {
  MESSAGE_AUDIENCES,
  MESSAGE_CHANNELS,
  MessageProblem,
  resolveRecipients,
  sendAdminMessage,
  type MessageAudience,
  type MessageChannel,
  type MessageInput,
} from "@/lib/admin-messaging";
import { ApiFailure, UUID, readBody, textField, withAdmin } from "@/lib/api-route";
import { emailEnabled } from "@/lib/email";

export const dynamic = "force-dynamic";
// Group emails can take a while.
export const maxDuration = 300;

/*
 * Admin messages: email / QuantumLearn notification / phone push.
 *
 * GET  /api/admin/messages?page=&userId=
 *        history, newest first; with userId only messages sent to that
 *        person directly
 * POST /api/admin/messages            send
 * POST /api/admin/messages?preview=1  how many people would get it
 *   body { audience, recipientIds?, organizationId?, channels[], subject, body, link? }
 */

type MessageRow = {
  id: string;
  created_by: string | null;
  audience: string;
  recipient_ids: string[];
  organization_id: string | null;
  channels: string[];
  subject: string;
  body: string;
  link: string | null;
  status: string;
  recipient_total: number;
  in_app_count: number;
  push_count: number;
  email_count: number;
  email_failed: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

const MISSING = "Messaging isn't set up yet. Run the admin app migration (20261210000000) in Supabase.";

function parseInput(body: Record<string, unknown>): MessageInput {
  const audience = body.audience as MessageAudience;
  if (!MESSAGE_AUDIENCES.includes(audience)) throw new ApiFailure("Pick who gets this message.", 400);

  const channels = Array.isArray(body.channels)
    ? [...new Set(body.channels.filter((c): c is MessageChannel => MESSAGE_CHANNELS.includes(c as MessageChannel)))]
    : [];
  if (!channels.length) throw new ApiFailure("Pick at least one way to send it: email, notification or push.", 400);

  const recipientIds = Array.isArray(body.recipientIds) ? body.recipientIds.filter((id): id is string => typeof id === "string" && UUID.test(id)) : [];
  const organizationId = typeof body.organizationId === "string" && UUID.test(body.organizationId) ? body.organizationId : null;

  let link: string | null = null;
  if (typeof body.link === "string" && body.link.trim()) {
    const raw = body.link.trim();
    // A site path ("/courses") or a full https link.
    if (/^\/[^/\\]/.test(raw) && raw.length <= 500) link = raw;
    else {
      try {
        const url = new URL(raw);
        if (url.protocol !== "https:" || url.username || raw.length > 500) throw new Error();
        link = url.toString();
      } catch {
        throw new ApiFailure("The link must start with / (a page on the site) or https://.", 400);
      }
    }
  }

  return {
    audience,
    recipientIds,
    organizationId,
    channels,
    subject: textField(body.subject, "Subject", 160),
    body: textField(body.body, "Message", 5000),
    link,
  };
}

export async function GET(request: Request) {
  return withAdmin("ADMIN_MESSAGES", async ({ adminSupabase: db, admin }) => {
    const sp = new URL(request.url).searchParams;
    const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));
    const pageSize = 25;
    const userId = sp.get("userId");

    let query = db
      .from("admin_messages")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    if (userId) {
      if (!UUID.test(userId)) throw new ApiFailure("Pick a valid user.", 400);
      query = query.contains("recipient_ids", [userId]);
    }
    const { data, error, count } = await query;
    if (error) {
      const code = (error as { code?: string }).code;
      if (code === "42P01" || code === "PGRST205") throw new ApiFailure(MISSING, 503);
      throw error;
    }
    const rows = (data ?? []) as MessageRow[];

    // Names for senders and (for one-to-few messages) recipients.
    const people = new Set<string>();
    for (const r of rows) {
      if (r.created_by) people.add(r.created_by);
      for (const id of r.recipient_ids.slice(0, 3)) people.add(id);
    }
    const orgIds = [...new Set(rows.map((r) => r.organization_id).filter((x): x is string => !!x))];
    const [{ data: profiles }, { data: orgs }] = await Promise.all([
      people.size ? db.from("profiles").select("id, full_name, username").in("id", [...people]) : Promise.resolve({ data: [] }),
      orgIds.length ? db.from("organizations").select("id, name").in("id", orgIds) : Promise.resolve({ data: [] }),
    ]);
    const name = new Map((profiles ?? []).map((p: { id: string; full_name: string | null; username: string | null }) => [p.id, displayName(p)]));
    const orgName = new Map((orgs ?? []).map((o: { id: string; name: string }) => [o.id, o.name]));

    return {
      messages: rows.map((r) => ({
        ...r,
        sender_name: r.created_by ? (r.created_by === admin.id ? "You" : name.get(r.created_by) ?? "Former admin") : "Former admin",
        recipient_names: r.recipient_ids.slice(0, 3).map((id) => name.get(id) ?? "Deleted account"),
        organization_name: r.organization_id ? orgName.get(r.organization_id) ?? "Deleted college" : null,
      })),
      pagination: { page, pageSize, total: count ?? 0, totalPages: Math.max(1, Math.ceil((count ?? 0) / pageSize)) },
      emailEnabled: emailEnabled(),
    };
  });
}

export async function POST(request: Request) {
  return withAdmin("ADMIN_MESSAGES", async ({ supabase, adminSupabase: db, admin }) => {
    const preview = new URL(request.url).searchParams.get("preview") === "1";
    const body = await readBody(request);

    try {
      if (preview) {
        const audience = body.audience as MessageAudience;
        if (!MESSAGE_AUDIENCES.includes(audience)) throw new ApiFailure("Pick who gets this message.", 400);
        const recipients = await resolveRecipients(db, {
          audience,
          recipientIds: Array.isArray(body.recipientIds) ? body.recipientIds.filter((id): id is string => typeof id === "string" && UUID.test(id)) : [],
          organizationId: typeof body.organizationId === "string" && UUID.test(body.organizationId) ? body.organizationId : null,
        });
        return { recipients: recipients.length, sample: recipients.slice(0, 5).map((r) => r.name ?? "Unnamed user"), emailEnabled: emailEnabled() };
      }

      const input = parseInput(body);
      const result = await sendAdminMessage(db, admin.id, input);
      await writeAdminAuditLog({
        supabase,
        action: "message.sent",
        resourceType: "admin_message",
        resourceId: result.id,
        newData: { audience: input.audience, channels: input.channels, subject: input.subject, recipients: result.recipients },
        metadata: { inApp: result.inApp, push: result.push, email: result.email, emailFailed: result.emailFailed },
      });
      return { result };
    } catch (error) {
      if (error instanceof MessageProblem) throw new ApiFailure(error.message, error.status);
      throw error;
    }
  });
}
