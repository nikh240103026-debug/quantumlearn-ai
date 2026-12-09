import "server-only";

import { redirect } from "next/navigation";
import { NextResponse } from "next/server";

import { createSupabaseServerClient, missingSecondFactor } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { signInPath } from "@/lib/return-to";

export type AdminUser = {
  id: string;
  email: string | null;
  role: string;
  full_name: string | null;
  username: string | null;
  institute: string | null;
  branch: string | null;
  avatar_url: string | null;
};

/*
 * Administrators who turned on two-factor sign-in must have used it for
 * this session. The session's level is only read after getUser() has
 * verified the token with Supabase.
 */
export async function needsSecondFactor(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  factors: { status: string }[] | undefined,
): Promise<boolean> {
  // Reads the level from the verified access token, so it also works for
  // the admin app's bearer tokens (a bearer client has no session).
  return missingSecondFactor(supabase, factors);
}

export async function getAdminUser(): Promise<AdminUser | null> {
  const supabase =
    await createSupabaseServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const {
    data: profile,
    error: profileError,
  } = await supabase
    .from("profiles")
    .select(
      `
        id,
        role,
        full_name,
        username,
        institute,
        branch,
        avatar_url
      `,
    )
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error(
      "[ADMIN_AUTH] Failed to load administrator profile:",
      profileError,
    );

    return null;
  }

  if (!profile || profile.role !== "admin") {
    return null;
  }

  if (await needsSecondFactor(supabase, user.factors)) {
    redirect("/two-factor?next=/admin");
  }

  return {
    id: user.id,
    email: user.email ?? null,
    role: profile.role,
    full_name: profile.full_name ?? null,
    username: profile.username ?? null,
    institute: profile.institute ?? null,
    branch: profile.branch ?? null,
    avatar_url: profile.avatar_url ?? null,
  };
}

export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getAdminUser();

  if (!admin) {
    redirect(signInPath("/admin"));
  }

  return admin;
}

/*
 * ---------------------------------------------------------------
 * API ADMIN AUTHORIZATION
 * ---------------------------------------------------------------
 *
 * `supabase`
 *   Authenticated user-scoped client.
 *   Used to establish who is making the request.
 *
 * `adminSupabase`
 *   Server-only service-role client.
 *   Used only after admin authorization succeeds.
 *
 * This prevents normal RLS policies from blocking legitimate
 * administrator-wide reads.
 */

export async function requireAdminApi(): Promise<{
  supabase: Awaited<
    ReturnType<typeof createSupabaseServerClient>
  >;
  adminSupabase: ReturnType<
    typeof createSupabaseAdminClient
  >;
  admin: AdminUser;
}> {
  const supabase =
    await createSupabaseServerClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new AdminAuthorizationError(
      "Unauthorized",
      401,
    );
  }

  const {
    data: profile,
    error: profileError,
  } = await supabase
    .from("profiles")
    .select(
      `
        id,
        role,
        full_name,
        username,
        institute,
        branch,
        avatar_url
      `,
    )
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error(
      "[ADMIN_AUTH_API] Failed to load administrator profile:",
      profileError,
    );

    throw new AdminAuthorizationError(
      "Unable to verify administrator access.",
      403,
    );
  }

  if (!profile || profile.role !== "admin") {
    throw new AdminAuthorizationError(
      "Forbidden",
      403,
    );
  }

  if (await needsSecondFactor(supabase, user.factors)) {
    throw new AdminAuthorizationError(
      "Two-factor sign-in is required.",
      403,
      "mfa_required",
    );
  }

  /*
   * Admin tools reach every account, so they need two-factor sign-in to
   * be turned on, not just used when it happens to be. The admin app
   * walks the admin through setting it up (that goes straight to
   * Supabase Auth, so it can't be blocked by this check).
   * ADMIN_ALLOW_SINGLE_FACTOR=true switches this off (e.g. local dev).
   */
  if (
    process.env.ADMIN_ALLOW_SINGLE_FACTOR !== "true" &&
    !user.factors?.some((factor) => factor.status === "verified")
  ) {
    throw new AdminAuthorizationError(
      "Turn on two-factor sign-in before using admin tools.",
      403,
      "mfa_enrollment_required",
    );
  }

  const adminSupabase =
    createSupabaseAdminClient();

  return {
    supabase,
    adminSupabase,
    admin: {
      id: user.id,
      email: user.email ?? null,
      role: profile.role,
      full_name: profile.full_name ?? null,
      username: profile.username ?? null,
      institute: profile.institute ?? null,
      branch: profile.branch ?? null,
      avatar_url: profile.avatar_url ?? null,
    },
  };
}

/*
 * Map an error from an admin API handler to a response:
 *   - 401/403 for missing or non-admin sessions (not a 500)
 *   - 400 for an unparseable JSON body
 *   - otherwise a generic 500; details stay in the server log
 */
export function adminErrorResponse(
  error: unknown,
  fallbackMessage: string,
  logLabel = "[ADMIN_API]",
): NextResponse {
  if (error instanceof AdminAuthorizationError) {
    return NextResponse.json(
      { error: error.message, ...(error.code && { code: error.code }) },
      { status: error.status },
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  // Deliberate validation errors thrown with { status: 400 }.
  if (
    error instanceof Error &&
    (error as Error & { status?: unknown }).status === 400
  ) {
    return NextResponse.json(
      { error: error.message },
      { status: 400 },
    );
  }

  // Database rule violations are the admin's input, not a server fault:
  // say which rule was hit instead of a generic 500.
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  const DB_MESSAGES: Record<string, [string, number]> = {
    "23505": ["A record with this value already exists.", 409],
    "23503": ["This record is linked to other records, so it can't be changed or removed this way.", 409],
    "23514": ["The database doesn't accept that value. Pick one of the listed options.", 400],
    "23502": ["A required field is empty.", 400],
    "22P02": ["One of the values has the wrong format.", 400],
    "22001": ["One of the values is too long.", 400],
  };
  if (DB_MESSAGES[code]) {
    console.warn(logLabel, code, (error as { message?: string }).message);
    const [message, status] = DB_MESSAGES[code];
    return NextResponse.json({ error: message }, { status });
  }

  console.error(logLabel, error);

  return NextResponse.json(
    { error: fallbackMessage },
    { status: 500 },
  );
}

export class AdminAuthorizationError extends Error {
  status: 401 | 403;
  /** Lets the admin app tell "use your code" from "set up two-factor". */
  code?: "mfa_required" | "mfa_enrollment_required";

  constructor(
    message: string,
    status: 401 | 403,
    code?: "mfa_required" | "mfa_enrollment_required",
  ) {
    super(message);

    this.name =
      "AdminAuthorizationError";

    this.status = status;
    this.code = code;
  }
}

/*
 * ---------------------------------------------------------------
 * ADMIN AUDIT LOG
 * ---------------------------------------------------------------
 *
 * Audit logging intentionally uses the authenticated client
 * rather than blindly switching to service-role execution,
 * because the database function may rely on auth.uid().
 */

export async function writeAdminAuditLog({
  supabase,
  action,
  resourceType,
  resourceId,
  previousData,
  newData,
  metadata,
  ipAddress,
  userAgent,
}: {
  supabase: Awaited<
    ReturnType<typeof createSupabaseServerClient>
  >;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  previousData?: unknown;
  newData?: unknown;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const { error } =
    await supabase.rpc(
      "write_admin_audit_log",
      {
        p_action: action,
        p_resource_type: resourceType,
        p_resource_id:
          resourceId ?? null,
        p_previous_data:
          previousData === undefined
            ? null
            : previousData,
        p_new_data:
          newData === undefined
            ? null
            : newData,
        p_metadata:
          metadata ?? {},
        p_ip_address:
          ipAddress ?? null,
        p_user_agent:
          userAgent ?? null,
      },
    );

  if (!error) return true;

  /*
   * The RPC needs auth.uid() from the admin's own session, which isn't
   * always present (e.g. a session refreshed mid-request). The live
   * table had no entries at all while admins were editing content, so
   * fall back to a direct insert with the service role. The admin id
   * comes from the verified session, never from the request.
   */
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { error: insertError } = await createSupabaseAdminClient()
        .from("admin_audit_logs")
        .insert({
          admin_user_id: user.id,
          action,
          resource_type: resourceType,
          resource_id: resourceId ?? null,
          previous_data: previousData === undefined ? null : previousData,
          new_data: newData === undefined ? null : newData,
          metadata: { ...(metadata ?? {}), via: "fallback" },
          ip_address: ipAddress ?? null,
          user_agent: userAgent ?? null,
        });

      if (!insertError) return true;

      console.error("[ADMIN_AUDIT_LOG] fallback insert failed:", insertError);
    }
  } catch (fallbackError) {
    console.error("[ADMIN_AUDIT_LOG] fallback threw:", fallbackError);
  }

  // Every caller writes the audit entry AFTER the change has been
  // committed. Throwing here reported a successful change as a 500,
  // and the admin's retry then failed (duplicate slug / 404).
  // Log loudly instead; the change itself already happened.
  console.error(
    "[ADMIN_AUDIT_LOG] FAILED to record audit event:",
    { action, resourceType, resourceId },
    error,
  );

  return false;
}