import "server-only";

import type { Tier } from "@/lib/premium-catalog";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export type Membership = { tier: Tier | null; until: string | null };

const NONE: Membership = { tier: null, until: null };

/**
 * The plan this learner holds now: Premium Pro, Premium or none, and when it
 * ends. "None" too if the database can't say (e.g. before the migration).
 */
export async function getMembership(userId: string): Promise<Membership> {
  const { data, error } = await createSupabaseAdminClient().rpc("premium_status", { p_user_id: userId });
  if (error) {
    console.error("[PREMIUM] status:", error.message);
    return NONE;
  }
  const value = (data ?? {}) as { tier?: unknown; until?: unknown };
  const tier = value.tier === "premium" || value.tier === "pro" ? value.tier : null;
  return { tier, until: tier && typeof value.until === "string" ? value.until : null };
}
