import { NextResponse } from "next/server";

import { ApiFailure, UUID } from "@/lib/api-route";
import { confirmOrder, validWebhook } from "@/lib/billing";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

// Called by Razorpay. A failure makes Razorpay try again later.
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validWebhook(raw, request.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  try {
    const event = JSON.parse(raw);
    if (event.event === "payment_link.paid") {
      const id = event.payload?.payment_link?.entity?.reference_id;
      if (typeof id === "string" && UUID.test(id)) await confirmOrder(id);
    } else if (event.event === "refund.processed") {
      // Refunded in the Razorpay dashboard. A partial refund keeps access.
      const payment = event.payload?.payment?.entity;
      if (payment?.status === "refunded" && typeof payment.id === "string") {
        const { error } = await createSupabaseAdminClient()
          .from("orders")
          .update({ status: "refunded", refunded_at: new Date().toISOString() })
          .eq("payment_id", payment.id)
          .eq("status", "paid");
        if (error) throw error;
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    // Someone else's order on the same Razorpay account: nothing to retry.
    if (error instanceof ApiFailure && error.status === 404) return NextResponse.json({ ok: true });
    console.error("[BILLING_WEBHOOK]", error);
    return NextResponse.json({ error: "Failed." }, { status: 500 });
  }
}
