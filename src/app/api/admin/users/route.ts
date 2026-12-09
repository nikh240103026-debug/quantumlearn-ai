import { NextResponse, type NextRequest } from "next/server";

import { adminErrorResponse, requireAdminApi, writeAdminAuditLog } from "@/lib/admin";
import type { createSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  USER_SORTS,
  USER_STATUSES,
  displayName,
  isUserRole,
  type DirectoryResponse,
  type DirectoryUser,
  type UserRole,
  type UserSort,
  type UserStatus,
} from "@/components/admin/users/types";

export const dynamic = "force-dynamic";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BATCH = 1000; // PostgREST and GoTrue both return at most 1000 rows per call.
const MAX_BATCHES = 200; // Safety stop: 200k accounts.
const MAX_PAGE_SIZE = 100;
const EXPORT_LIMIT = 5000;
const DAY = 24 * 60 * 60 * 1000;

const PROFILE_COLUMNS = "id, full_name, username, role, created_at, updated_at, institute, city";

type ProfileRow = {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string;
  created_at: string | null;
  updated_at: string | null;
  institute: string | null;
  city: string | null;
};

type AuthRow = {
  email: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  suspended: boolean;
};

function badRequest(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function requestMeta(request: NextRequest) {
  return {
    ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
    userAgent: request.headers.get("user-agent"),
  };
}

function positiveInt(value: string | null, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

function isBanned(bannedUntil: string | null | undefined) {
  return !!bannedUntil && Date.parse(bannedUntil) > Date.now();
}

/* ----------------------------------------------------------------
   LOADERS
   Email, sign-in time, confirmation and bans live in auth.users, not
   profiles, so both are loaded in full and joined here. Filtering,
   sorting and paging then happen on the joined rows, so a search by
   email and the totals are always right.
---------------------------------------------------------------- */

async function loadProfiles(db: AdminClient): Promise<ProfileRow[]> {
  const rows: ProfileRow[] = [];
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await db
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .order("id", { ascending: true })
      .range(i * BATCH, i * BATCH + BATCH - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as ProfileRow[]));
    if (!data || data.length < BATCH) break;
  }
  return rows;
}

async function loadAuthUsers(db: AdminClient): Promise<Map<string, AuthRow>> {
  const map = new Map<string, AuthRow>();
  for (let page = 1; page <= MAX_BATCHES; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: BATCH });
    // Re-thrown as a plain Error: an AuthError carries its own status,
    // which would otherwise reach the admin as a confusing 400.
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    for (const u of data.users) {
      map.set(u.id, {
        email: u.email ?? null,
        created_at: u.created_at ?? null,
        last_sign_in_at: u.last_sign_in_at ?? null,
        email_confirmed: !!(u.email_confirmed_at ?? u.confirmed_at),
        suspended: isBanned(u.banned_until),
      });
    }
    if (data.users.length < BATCH) break;
  }
  return map;
}

function merge(profiles: ProfileRow[], auth: Map<string, AuthRow>): DirectoryUser[] {
  return profiles.map((p) => {
    const a = auth.get(p.id);
    const suspended = a?.suspended ?? false;
    const emailConfirmed = a?.email_confirmed ?? false;
    const status: UserStatus = suspended ? "suspended" : emailConfirmed ? "active" : "unverified";
    return {
      id: p.id,
      full_name: p.full_name,
      username: p.username,
      email: a?.email ?? null,
      role: p.role,
      created_at: p.created_at ?? a?.created_at ?? null,
      updated_at: p.updated_at,
      last_sign_in_at: a?.last_sign_in_at ?? null,
      email_confirmed: emailConfirmed,
      suspended,
      status,
      institute: p.institute,
      city: p.city,
    };
  });
}

function compare(sort: UserSort, dir: "asc" | "desc") {
  const sign = dir === "asc" ? 1 : -1;
  return (a: DirectoryUser, b: DirectoryUser) => {
    let result: number;
    if (sort === "name") {
      result = displayName(a).localeCompare(displayName(b), "en", { sensitivity: "base" }) * sign;
    } else {
      const av = a[sort] ? Date.parse(a[sort] as string) : NaN;
      const bv = b[sort] ? Date.parse(b[sort] as string) : NaN;
      // Missing dates (never signed in) always go last.
      if (Number.isNaN(av) && Number.isNaN(bv)) result = 0;
      else if (Number.isNaN(av)) return 1;
      else if (Number.isNaN(bv)) return -1;
      else result = (av - bv) * sign;
    }
    return result || a.id.localeCompare(b.id);
  };
}

/* ----------------------------------------------------------------
   GET /api/admin/users
   ?search=&role=all|student|tutor|researcher|admin
   &status=all|active|suspended|unverified
   &sort=created_at|name|last_sign_in_at&dir=asc|desc
   &page=1&pageSize=25   (or &export=1 for up to 5000 rows)
---------------------------------------------------------------- */

export async function GET(request: NextRequest) {
  try {
    const { supabase, adminSupabase } = await requireAdminApi();
    const sp = request.nextUrl.searchParams;

    const search = (sp.get("search") ?? "").trim().toLowerCase().slice(0, 200);
    const role = sp.get("role")?.trim() || "all";
    const status = sp.get("status")?.trim() || "all";
    const sort = (sp.get("sort")?.trim() || "created_at") as UserSort;
    const dir = sp.get("dir") === "asc" ? "asc" : "desc";
    const isExport = sp.get("export") === "1";

    if (role !== "all" && !isUserRole(role)) return badRequest("Unknown role filter.");
    if (status !== "all" && !(USER_STATUSES as readonly string[]).includes(status)) {
      return badRequest("Unknown status filter.");
    }
    if (!(USER_SORTS as readonly string[]).includes(sort)) return badRequest("Unknown sort order.");

    const pageSize = isExport ? EXPORT_LIMIT : Math.min(positiveInt(sp.get("pageSize"), 25), MAX_PAGE_SIZE);
    const requestedPage = isExport ? 1 : positiveInt(sp.get("page"), 1);

    const [profiles, auth] = await Promise.all([loadProfiles(adminSupabase), loadAuthUsers(adminSupabase)]);
    const everyone = merge(profiles, auth);

    const weekAgo = Date.now() - 7 * DAY;
    const stats: DirectoryResponse["stats"] = {
      total: everyone.length,
      admins: everyone.filter((u) => u.role === "admin").length,
      tutors: everyone.filter((u) => u.role === "tutor").length,
      newLast7Days: everyone.filter((u) => u.created_at && Date.parse(u.created_at) >= weekAgo).length,
      suspended: everyone.filter((u) => u.suspended).length,
      unverified: everyone.filter((u) => !u.email_confirmed).length,
    };

    // Search + status first; the role tabs count what is left.
    let matched = everyone;
    if (search) {
      matched = matched.filter(
        (u) =>
          u.id === search ||
          u.full_name?.toLowerCase().includes(search) ||
          u.username?.toLowerCase().includes(search) ||
          u.email?.toLowerCase().includes(search),
      );
    }
    if (status !== "all") matched = matched.filter((u) => u.status === status);

    const roleCounts = { all: matched.length, student: 0, tutor: 0, researcher: 0, admin: 0 } as DirectoryResponse["roleCounts"];
    for (const u of matched) if (isUserRole(u.role)) roleCounts[u.role as UserRole] += 1;

    if (role !== "all") matched = matched.filter((u) => u.role === role);
    matched.sort(compare(sort, dir));

    const total = matched.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    // Asking for a page past the end (e.g. after a filter shrank the list)
    // returns the last page instead of an empty one.
    const page = Math.min(requestedPage, totalPages);
    const users = matched.slice((page - 1) * pageSize, page * pageSize);

    if (isExport) {
      // Exports contain email addresses, so they are audited.
      await writeAdminAuditLog({
        supabase,
        action: "users.exported",
        resourceType: "users",
        metadata: { search: search || null, role, status, rows: users.length },
        ...requestMeta(request),
      });
    }

    const body: DirectoryResponse = {
      users,
      pagination: { page, pageSize, total, totalPages },
      roleCounts,
      stats,
      ...(isExport && total > EXPORT_LIMIT ? { truncated: true } : {}),
    };
    return NextResponse.json(body);
  } catch (error) {
    return adminErrorResponse(error, "Unable to load users.", "[ADMIN_USERS_GET]");
  }
}

/* ----------------------------------------------------------------
   PATCH /api/admin/users   { userId, role }
---------------------------------------------------------------- */

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, adminSupabase, admin } = await requireAdminApi();
    const body = await request.json();

    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const nextRole = body?.role;

    if (!UUID.test(userId)) return badRequest("Pick a valid user.");
    if (!isUserRole(nextRole)) return badRequest("Pick one of the listed roles.");

    if (userId === admin.id && nextRole !== "admin") {
      return badRequest("You can't remove your own admin role. Ask another admin to do it.");
    }

    const { data: existing, error: lookupError } = await adminSupabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", userId)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) return badRequest("User not found.", 404);

    if (existing.role === nextRole) {
      return NextResponse.json({ user: existing, changed: false });
    }

    if (existing.role === "admin") {
      const { count, error } = await adminSupabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if (error) throw error;
      if ((count ?? 0) <= 1) {
        return badRequest("This is the only admin. Make someone else an admin first.", 409);
      }
    }

    if (nextRole === "admin") {
      const { data: authData, error } = await adminSupabase.auth.admin.getUserById(userId);
      if (error || !authData.user) return badRequest("This account no longer exists.", 404);
      if (isBanned(authData.user.banned_until)) {
        return badRequest("This account is suspended. Restore it before making them an admin.", 409);
      }
    }

    const { data: updated, error: updateError } = await adminSupabase
      .from("profiles")
      .update({ role: nextRole, updated_at: new Date().toISOString() })
      .eq("id", userId)
      .select(PROFILE_COLUMNS)
      .single();
    if (updateError) throw updateError;

    // Two admins demoting each other at the same moment could both pass
    // the check above. Re-check and undo if nobody is left.
    if (existing.role === "admin") {
      const { count } = await adminSupabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if (count === 0) {
        await adminSupabase.from("profiles").update({ role: "admin" }).eq("id", userId);
        return badRequest("This is the only admin. Make someone else an admin first.", 409);
      }
    }

    await writeAdminAuditLog({
      supabase,
      action: "user.role_changed",
      resourceType: "user",
      resourceId: userId,
      previousData: { role: existing.role },
      newData: { role: updated.role },
      metadata: { changedBy: admin.id },
      ...requestMeta(request),
    });

    return NextResponse.json({ user: updated, changed: true });
  } catch (error) {
    return adminErrorResponse(error, "Unable to change the role.", "[ADMIN_USERS_PATCH]");
  }
}
