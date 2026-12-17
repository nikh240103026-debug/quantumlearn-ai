import { NextResponse } from "next/server";

import { getOffers } from "@/lib/offers";

// Read at request time: built ahead, it would keep what was on sale at build time.
export const dynamic = "force-dynamic";

/**
 * GET: what is on sale, for the premium section, badges and box. Public and
 * the same for everyone, so the CDN may keep it for a minute. Browsers may
 * not: an old copy would hide a pass that has since gone on sale.
 */
export async function GET() {
  return NextResponse.json(
    { offers: await getOffers() },
    { headers: { "Cache-Control": "no-store", "CDN-Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
