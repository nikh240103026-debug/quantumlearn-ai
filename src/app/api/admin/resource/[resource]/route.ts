import { after, NextRequest, NextResponse } from "next/server";

import { adminErrorResponse, requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import { getResource, validateFields, type ResourceDef } from "@/lib/admin-resources";
import { publishProblem, type BankQuestion } from "@/lib/practice/question-quality";
import { broadcastNotification } from "@/lib/notifications/notify";
import { announceDecision, decideRole, ROLE_DECISIONS } from "@/lib/role-requests";
import type { NotificationType } from "@/lib/notifications/notification-service";

export const dynamic = "force-dynamic";

/*
 * Generic admin API for the resources declared in lib/admin-resources.ts.
 *
 * - Authorization: requireAdminApi() (admin role + 2FA when enrolled).
 *   After that check, reads and writes use the service role so admin
 *   views never depend on per-table RLS policies.
 * - Only declared fields can be written, and values are validated.
 * - Every write is recorded in the audit log.
 */

type Row = Record<string, unknown> & { id: string };
type Ctx = { params: Promise<{ resource: string }> };
type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function listColumns(def: ResourceDef, columns: string[] | null): string {
  if (!def.omitFromList?.length || !columns) return "*";
  return columns.filter((c) => !def.omitFromList!.includes(c)).join(",");
}

/* -------------------------------------------------------------- enrich */

async function enrich(db: Db, def: ResourceDef, rows: Row[]) {
  const users: Record<string, { id: string; name: string | null; email: string | null }> = {};
  const refs: Record<string, Record<string, string>> = {};

  const userIds = new Set<string>();
  for (const r of rows) for (const c of def.userColumns ?? []) if (typeof r[c] === "string" && UUID.test(r[c] as string)) userIds.add(r[c] as string);

  const tasks: Promise<void>[] = [];
  if (userIds.size) {
    tasks.push(
      (async () => {
        const { data } = await db.from("profiles").select("id, full_name, username").in("id", [...userIds]);
        for (const p of data ?? []) users[p.id] = { id: p.id, name: p.full_name || p.username || null, email: null };
      })(),
    );
  }
  for (const ref of def.refs ?? []) {
    const ids = [...new Set(rows.map((r) => r[ref.column]).filter((v): v is string => typeof v === "string" && UUID.test(v)))];
    if (!ids.length) continue;
    tasks.push(
      (async () => {
        const { data } = await db.from(ref.table).select(`id, ${ref.label}`).in("id", ids);
        refs[ref.column] = Object.fromEntries(((data ?? []) as unknown as Row[]).map((d) => [d.id, String(d[ref.label] ?? "")]));
      })(),
    );
  }
  await Promise.all(tasks);
  return { users, refs };
}

/* ------------------------------------------------------------------ GET */

export async function GET(req: NextRequest, { params }: Ctx) {
  try {
    const { resource } = await params;
    const def = getResource(resource);
    if (!def) return fail("Unknown admin resource.", 404);
    const { adminSupabase: db } = await requireAdminApi();
    const sp = req.nextUrl.searchParams;

    const id = sp.get("id");
    if (id) {
      if (!UUID.test(id)) return fail("Invalid record id.");
      const { data, error } = await db.from(def.table).select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) return fail("Record not found.", 404);
      const extra = await enrich(db, def, [data as Row]);
      return NextResponse.json({ data, ...extra });
    }

    const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(sp.get("pageSize")) || 25)));
    const search = (sp.get("search") || "").trim().slice(0, 100);
    const status = sp.get("status") || "all";
    const sortKey = sp.get("sort") || def.defaultSort.key;
    const sortDir = sp.get("dir") === "asc" ? "asc" : sp.get("dir") === "desc" ? "desc" : def.defaultSort.dir;

    if (!def.sortable.includes(sortKey)) return fail("This column can't be sorted.");
    if (status !== "all" && !(def.statusColumn && def.statuses?.includes(status))) return fail("Unknown status filter.");

    // Find the table's columns once (cheap: one row) so large columns can be left out.
    let columns: string[] | null = null;
    if (def.omitFromList?.length) {
      const probe = await db.from(def.table).select("*").limit(1);
      if (probe.error) throw probe.error;
      columns = probe.data?.[0] ? Object.keys(probe.data[0]) : null;
    }

    const safe = search.replace(/[%_,()*\\:"]/g, " ").trim();
    let q = db.from(def.table).select(listColumns(def, columns), { count: "exact" });
    if (safe && def.searchColumns.length) q = q.or(def.searchColumns.map((c) => `${c}.ilike.%${safe}%`).join(","));
    if (status !== "all" && def.statusColumn) q = q.eq(def.statusColumn, status);
    q = q.order(sortKey, { ascending: sortDir === "asc", nullsFirst: false });
    if (sortKey !== "created_at" && sortKey !== "id") q = q.order("id", { ascending: true });
    q = q.range((page - 1) * pageSize, page * pageSize - 1);

    const counts: Record<string, number> = {};
    const countTasks =
      def.statusColumn && def.statuses
        ? ["all", ...def.statuses].map(async (s) => {
            let cq = db.from(def.table).select("id", { count: "exact", head: true });
            if (s !== "all") cq = cq.eq(def.statusColumn!, s);
            if (safe && def.searchColumns.length) cq = cq.or(def.searchColumns.map((c) => `${c}.ilike.%${safe}%`).join(","));
            const { count } = await cq;
            counts[s] = count ?? 0;
          })
        : [];

    const [{ data, error, count }] = await Promise.all([q, ...countTasks]);
    if (error) throw error;
    const rows = (data ?? []) as unknown as Row[];
    const extra = await enrich(db, def, rows);
    const total = count ?? 0;

    return NextResponse.json({
      data: rows,
      ...extra,
      counts: def.statusColumn ? counts : null,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  } catch (e) {
    return adminErrorResponse(e, "Unable to load records.", "[ADMIN_RESOURCE_GET]");
  }
}

/* ------------------------------------------------------ extra validation */

function checkQuestion(payload: Record<string, unknown>, current?: Row): string | null {
  const options = "options" in payload ? payload.options : current?.options;
  const answer = "correct_answer" in payload ? payload.correct_answer : current?.correct_answer;
  if (!Array.isArray(options) || options.length < 2 || options.some((o) => typeof o !== "string" || !o.trim())) {
    return "Options must be a list of at least two non-empty texts.";
  }
  if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= options.length) {
    return `Correct option must be a whole number from 0 to ${options.length - 1}.`;
  }
  return null;
}

function toBankQuestion(row: Row): BankQuestion {
  return {
    id: String(row.id),
    question: typeof row.question === "string" ? row.question : "",
    options: Array.isArray(row.options) ? row.options.map(String) : [],
    correctAnswer: typeof row.correct_answer === "number" ? row.correct_answer : null,
    explanation: typeof row.explanation === "string" ? row.explanation : null,
  };
}

/* ----------------------------------------------------------------- POST */

const NOTIFICATION_TYPE: Record<string, NotificationType> = { challenge: "new_challenge", achievement: "achievement", security: "security" };

export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const { resource } = await params;
    const def = getResource(resource);
    if (!def) return fail("Unknown admin resource.", 404);
    const { supabase, adminSupabase: db, admin } = await requireAdminApi();
    const body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Invalid request body.");

    const action = req.nextUrl.searchParams.get("action");
    if (action) return await runAction({ def, resource, action, body, db, supabase, adminId: admin.id });

    if (!def.create) return fail("New records can't be created here.", 405);
    const checked = validateFields(def.create, body, { partial: false });
    if (!checked.ok) return fail(checked.error);
    const payload: Record<string, unknown> = { ...checked.value };
    if (resource === "announcements" || resource === "notifications") {
      payload.created_by = admin.id;
      payload.status = "draft";
    }

    const { data, error } = await db.from(def.table).insert(payload).select("*").single();
    if (error) throw error;
    await writeAdminAuditLog({ supabase, action: `${resource}.created`, resourceType: resource, resourceId: (data as Row).id, newData: data });
    return NextResponse.json({ data }, { status: 201 });
  } catch (e) {
    return adminErrorResponse(e, "Unable to create record.", "[ADMIN_RESOURCE_POST]");
  }
}

async function runAction({
  def, resource, action, body, db, supabase, adminId,
}: {
  def: ResourceDef; resource: string; action: string; body: Record<string, unknown>; db: Db;
  supabase: Awaited<ReturnType<typeof requireAdminApi>>["supabase"]; adminId: string;
}) {
  const spec = def.actions?.find((a) => a.key === action);
  if (!spec) return fail("Unknown action.");
  const id = typeof body.id === "string" ? body.id : "";
  if (!UUID.test(id)) return fail("Record id is required.");

  const { data: current, error: readError } = await db.from(def.table).select("*").eq("id", id).maybeSingle();
  if (readError) throw readError;
  if (!current) return fail("Record not found.", 404);
  const row = current as Row;
  const status = def.statusColumn ? String(row[def.statusColumn] ?? "") : "";
  if (spec.when && !spec.when.includes(status)) return fail(`This can't be done while the ${def.singular} is ${status.replace(/_/g, " ")}.`, 409);

  const now = new Date().toISOString();
  let update: Record<string, unknown> | null = null;
  let note: Record<string, unknown> = {};

  if (action === "send" && (resource === "announcements" || resource === "notifications")) {
    const title = String(row.title ?? "").trim();
    const message = String((resource === "announcements" ? row.body : row.message) ?? "").trim();
    if (!title || !message) return fail("Add a title and a message before sending.");
    const audience = (["all", "students", "tutors", "admins"] as const).find((a) => a === row.audience) ?? "all";

    // Claim the record first, so two admins clicking Send at once can't
    // deliver it twice.
    const claimColumn = resource === "announcements" ? "published_at" : "started_at";
    const { data: claimed, error: claimError } = await db
      .from(def.table)
      .update({ [claimColumn]: now })
      .eq("id", id)
      .is(claimColumn, null)
      .in("status", spec.when ? [...spec.when] : [status])
      .select("id");
    if (claimError) throw claimError;
    if (!claimed?.length) return fail("This is already being sent.", 409);

    try {
      const type: NotificationType = resource === "notifications" ? NOTIFICATION_TYPE[String(row.type ?? "")] ?? "system" : "system";
      const delivered = await broadcastNotification({ title, message, type, audience });
      update = resource === "notifications" ? { status: "sent", sent_count: delivered, failed_count: 0, error_message: null, completed_at: new Date().toISOString() } : { status: "sent" };
      note = { delivered };
    } catch (sendError) {
      console.error("[ADMIN_BROADCAST] failed", sendError);
      await db
        .from(def.table)
        .update(resource === "notifications" ? { status: "failed", started_at: null, error_message: "Delivery failed. Try sending again." } : { published_at: null })
        .eq("id", id);
      return fail("Sending failed. Nothing was marked as sent; try again.", 502);
    }
  } else if (resource === "roleRequests") {
    const request = { user_id: String(row.user_id), designation: String(row.designation) };
    const role = ROLE_DECISIONS[action];
    const decision = await decideRole(db, request, role);
    if ("problem" in decision) return fail(decision.problem, 409);
    update = { status: decision.status, granted_role: decision.granted_role, decided_by: adminId, decided_at: now, updated_at: now };
    note = { userId: request.user_id, previousRole: decision.previousRole, role: decision.granted_role };
  } else if (action === "archive") update = { status: "archived" };
  else if (action === "cancel") update = { status: "cancelled" };
  else if (action === "revoke") update = { status: "revoked", revoked_at: now, revoked_by: adminId };
  else if (action === "reinstate") update = { status: "issued", revoked_at: null, revoked_by: null };
  else return fail("Unknown action.");

  const { data, error } = await db.from(def.table).update(update).eq("id", id).select("*").single();
  if (error) throw error;
  await writeAdminAuditLog({ supabase, action: `${resource}.${action}`, resourceType: resource, resourceId: id, previousData: row, newData: data, metadata: note });
  // Only once the answer is saved.
  if (resource === "roleRequests") {
    const request = { user_id: String(row.user_id), designation: String(row.designation) };
    after(() => announceDecision(db, request, ROLE_DECISIONS[action]).catch((failure) => console.error("[ROLE_REQUEST]", failure)));
  }
  return NextResponse.json({ data, ...note });
}

/* ---------------------------------------------------------------- PATCH */

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { resource } = await params;
    const def = getResource(resource);
    if (!def) return fail("Unknown admin resource.", 404);
    if (!def.update) return fail("These records are read-only.", 405);
    const { supabase, adminSupabase: db, admin } = await requireAdminApi();
    const body = (await req.json()) as Record<string, unknown>;
    const id = typeof body?.id === "string" ? body.id : "";
    if (!UUID.test(id)) return fail("Record id is required.");

    const checked = validateFields(def.update, body, { partial: true });
    if (!checked.ok) return fail(checked.error);
    const payload = checked.value;
    if (!Object.keys(payload).length) return fail("Nothing to change.");

    const { data: old, error: oldError } = await db.from(def.table).select("*").eq("id", id).maybeSingle();
    if (oldError) throw oldError;
    if (!old) return fail("Record not found.", 404);
    const oldRow = old as Row;

    if ((resource === "announcements" || resource === "notifications") && oldRow.status === "sent") {
      return fail("A sent message can't be edited. Create a new one instead.", 409);
    }
    if (resource === "questionBank") {
      const problem = checkQuestion(payload, oldRow);
      if (problem) return fail(problem);

      // A question learners can see must be fair to mark: four different
      // options, one specific stem, and no wrong option that is true.
      const next = { ...oldRow, ...payload };
      if (next.status === "published") {
        const { data: bank, error: bankError } = await db
          .from("practice_questions")
          .select("id, question, options, correct_answer")
          .eq("status", "published")
          .neq("id", id)
          .limit(5000);
        if (bankError) throw bankError;
        const unfair = publishProblem(
          toBankQuestion(next),
          ((bank ?? []) as Row[]).map(toBankQuestion),
        );
        if (unfair) return fail(`${unfair} Save it as a draft until it is fixed.`);
      }
    }
    if (resource === "reports" && typeof payload.status === "string") {
      const closed = payload.status === "resolved" || payload.status === "dismissed";
      payload.resolved_by = closed ? admin.id : null;
      payload.resolved_at = closed ? new Date().toISOString() : null;
    }
    if ("updated_at" in oldRow) payload.updated_at = new Date().toISOString();

    const { data, error } = await db.from(def.table).update(payload).eq("id", id).select("*").single();
    if (error) throw error;
    await writeAdminAuditLog({ supabase, action: `${resource}.updated`, resourceType: resource, resourceId: id, previousData: oldRow, newData: data });
    return NextResponse.json({ data });
  } catch (e) {
    return adminErrorResponse(e, "Unable to update record.", "[ADMIN_RESOURCE_PATCH]");
  }
}

/* --------------------------------------------------------------- DELETE */

export async function DELETE(req: NextRequest, { params }: Ctx) {
  try {
    const { resource } = await params;
    const def = getResource(resource);
    if (!def) return fail("Unknown admin resource.", 404);
    if (!def.deletable) return fail("These records can't be deleted.", 405);
    const { supabase, adminSupabase: db } = await requireAdminApi();
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!UUID.test(id)) return fail("Record id is required.");

    const { data: old, error: oldError } = await db.from(def.table).select("*").eq("id", id).maybeSingle();
    if (oldError) throw oldError;
    if (!old) return fail("Record not found.", 404);

    const { error } = await db.from(def.table).delete().eq("id", id);
    if (error) throw error;
    await writeAdminAuditLog({ supabase, action: `${resource}.deleted`, resourceType: resource, resourceId: id, previousData: old });
    return NextResponse.json({ success: true });
  } catch (e) {
    return adminErrorResponse(e, "Unable to delete record.", "[ADMIN_RESOURCE_DELETE]");
  }
}
