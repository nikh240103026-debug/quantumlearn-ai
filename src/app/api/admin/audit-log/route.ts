import { NextResponse, type NextRequest } from "next/server";

import { adminErrorResponse, requireAdminApi } from "@/lib/admin";

export const dynamic = "force-dynamic";

/*
 * Admin audit log: every change made in the admin console, newest first.
 *
 * GET ?page=&admin=<uuid>&resource=<type>&action=<text>&from=YYYY-MM-DD&to=YYYY-MM-DD
 *     &id=<uuid>   one entry (deep link from the dashboard)
 *     &export=1    up to 5000 matching entries for CSV, no paging
 */

type Db = Awaited<ReturnType<typeof requireAdminApi>>["adminSupabase"];

const PAGE_SIZE = 25;
const EXPORT_LIMIT = 5000;
const FACET_SCAN = 5000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Dates in the filter are India-time calendar days.
const IST = "+05:30";

type AuditRow = {
  id: string;
  admin_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  previous_data: unknown;
  new_data: unknown;
  metadata: unknown;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

type Person = { id: string; name: string | null; email: string | null };

function badRequest(message: string) {
  return Object.assign(new Error(message), { status: 400 });
}

function nextDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Names from profiles, emails from Supabase Auth. Failures leave a field empty. */
async function people(db: Db, ids: string[]): Promise<Map<string, Person>> {
  const map = new Map<string, Person>();
  if (!ids.length) return map;
  const { data } = await db.from("profiles").select("id, full_name, username").in("id", ids);
  for (const p of (data ?? []) as { id: string; full_name: string | null; username: string | null }[]) {
    map.set(p.id, { id: p.id, name: p.full_name?.trim() || p.username?.trim() || null, email: null });
  }
  await Promise.all(
    ids.map(async (id) => {
      try {
        const { data: auth } = await db.auth.admin.getUserById(id);
        const email = auth?.user?.email ?? null;
        map.set(id, { ...(map.get(id) ?? { id, name: null }), email });
      } catch {
        // leave the email empty
      }
    }),
  );
  return map;
}

export async function GET(request: NextRequest) {
  try {
    const { adminSupabase: db } = await requireAdminApi();
    const params = request.nextUrl.searchParams;

    const id = params.get("id")?.trim() || "";
    const adminId = params.get("admin")?.trim() || "";
    const resource = params.get("resource")?.trim().slice(0, 100) || "";
    const action = params.get("action")?.trim().slice(0, 100) || "";
    const from = params.get("from")?.trim() || "";
    const to = params.get("to")?.trim() || "";
    const exporting = params.get("export") === "1";
    const requestedPage = Number(params.get("page"));
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

    if (id && !UUID.test(id)) throw badRequest("That entry link isn't valid.");
    if (adminId && !UUID.test(adminId)) throw badRequest("Pick an admin from the list.");
    if ((from && !DATE.test(from)) || (to && !DATE.test(to))) throw badRequest("Dates must look like 2026-12-31.");
    if (from && to && from > to) throw badRequest("The start date is after the end date.");

    let query = db.from("admin_audit_logs").select("*", { count: "exact" });
    if (id) query = query.eq("id", id);
    if (adminId) query = query.eq("admin_user_id", adminId);
    if (resource) query = query.eq("resource_type", resource);
    // Escape LIKE wildcards so "%" and "_" are matched literally.
    if (action) query = query.ilike("action", `%${action.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    if (from) query = query.gte("created_at", `${from}T00:00:00${IST}`);
    if (to) query = query.lt("created_at", `${nextDay(to)}T00:00:00${IST}`);

    const ordered = query.order("created_at", { ascending: false }).order("id", { ascending: false });
    const list = exporting
      ? await ordered.limit(EXPORT_LIMIT)
      : await ordered.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

    if (list.error) {
      if (list.error.code === "PGRST205" || list.error.code === "42P01") {
        return NextResponse.json({ error: "The audit log table isn't set up yet. Run its migration in Supabase." }, { status: 503 });
      }
      // A page past the end (entries were removed meanwhile) is just empty.
      if (list.error.code !== "PGRST103") throw list.error;
    }

    const rows = (list.error ? [] : list.data ?? []) as AuditRow[];
    const total = list.error ? 0 : list.count ?? rows.length;

    // Filter choices: every current admin, plus anyone who appears in recent
    // entries (an admin who has since lost the role is still listed).
    const [admins, facets] = await Promise.all([
      db.from("profiles").select("id").eq("role", "admin"),
      exporting
        ? Promise.resolve({ data: [] as { admin_user_id: string | null; resource_type: string }[] })
        : db.from("admin_audit_logs").select("admin_user_id, resource_type").order("created_at", { ascending: false }).limit(FACET_SCAN),
    ]);
    const facetRows = (facets.data ?? []) as { admin_user_id: string | null; resource_type: string }[];
    const adminIds = new Set<string>([
      ...((admins.data ?? []) as { id: string }[]).map((a) => a.id),
      ...facetRows.map((f) => f.admin_user_id).filter((v): v is string => !!v),
      ...rows.map((r) => r.admin_user_id).filter((v): v is string => !!v),
    ]);
    const names = await people(db, [...adminIds]);

    const entries = rows.map((row) => ({
      ...row,
      admin: row.admin_user_id ? names.get(row.admin_user_id) ?? { id: row.admin_user_id, name: null, email: null } : null,
    }));

    return NextResponse.json(
      {
        entries,
        total,
        page,
        pageSize: exporting ? entries.length : PAGE_SIZE,
        totalPages: exporting ? 1 : Math.max(1, Math.ceil(total / PAGE_SIZE)),
        truncated: exporting && total > entries.length,
        admins: [...adminIds]
          .map((aid) => names.get(aid) ?? { id: aid, name: null, email: null })
          .sort((a, b) => (a.name || a.email || a.id).localeCompare(b.name || b.email || b.id)),
        resourceTypes: [...new Set(facetRows.map((f) => f.resource_type).filter(Boolean))].sort(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return adminErrorResponse(error, "Unable to load the audit log.", "[ADMIN_AUDIT_LOG]");
  }
}
