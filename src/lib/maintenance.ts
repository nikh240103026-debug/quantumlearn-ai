import "server-only";

import { NextResponse } from "next/server";

import { FEATURE_OFF_MESSAGE, getSetting, MAINTENANCE_MESSAGE } from "@/lib/platform-settings";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/*
 * Maintenance mode and feature switches for API routes.
 *
 * Routes built on `withUser` (lib/api-route.ts) get the maintenance check
 * for free. Older routes that create their own Supabase client call
 * `maintenancePause(user.id)` right after they know who is signed in, and
 * return its response if there is one.
 *
 * Not checked on purpose: /api/admin/**, auth callbacks, LTI launch, the
 * billing webhook, crons, /api/errors, support tickets, and account
 * deletion / security changes / recovery codes (people must always be able
 * to reach support and protect or remove their account).
 *
 * Writes the browser makes straight to Supabase (notes, flashcards, ...)
 * don't pass through here and are not paused.
 */

/** Maintenance pauses saving for everyone except admins. */
export function maintenanceBlocks(maintenanceOn: boolean, role: string | null | undefined): boolean {
  return maintenanceOn && role !== "admin";
}

/** For callers that already know the role. */
export async function isPausedForRole(role: string | null | undefined): Promise<boolean> {
  return maintenanceBlocks(await getSetting("maintenanceMode"), role);
}

/** A 503 response while maintenance is on (and the user isn't an admin), else null. */
export async function maintenancePause(userId: string): Promise<NextResponse | null> {
  if (!(await getSetting("maintenanceMode"))) return null;

  // Only looked up while maintenance is on, so normal requests pay nothing.
  const { data } = await createSupabaseAdminClient().from("profiles").select("role").eq("id", userId).maybeSingle();
  if (!maintenanceBlocks(true, data?.role)) return null;

  return NextResponse.json({ error: MAINTENANCE_MESSAGE }, { status: 503 });
}

/** A 503 response when an admin has switched this feature off, else null. */
export async function featurePause(key: keyof typeof FEATURE_OFF_MESSAGE): Promise<NextResponse | null> {
  if (await getSetting(key)) return null;
  return NextResponse.json({ error: FEATURE_OFF_MESSAGE[key] }, { status: 503 });
}
