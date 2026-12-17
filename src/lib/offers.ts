import "server-only";

import { paymentsEnabled } from "@/lib/billing";
import { kindOf, OFFER_ORDER, type Offer } from "@/lib/premium-catalog";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Products on sale, in the order the site shows them. Empty while payments
 * are off, so nothing is offered that can't be bought.
 */
export async function getOffers(): Promise<Offer[]> {
  if (!paymentsEnabled()) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("products")
    .select("id, kind, title, description, amount_paise, days, course_id")
    .eq("active", true)
    .order("amount_paise");
  if (error) {
    console.error("[OFFERS]", error);
    return [];
  }
  return ((data ?? []) as Offer[])
    .map((offer) => ({ ...offer, kind: kindOf(offer.kind), description: offer.description ?? "", course_id: offer.course_id ?? null }))
    .sort((a, b) => OFFER_ORDER.indexOf(a.kind) - OFFER_ORDER.indexOf(b.kind));
}
