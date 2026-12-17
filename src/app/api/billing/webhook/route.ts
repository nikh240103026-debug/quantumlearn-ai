import { NextResponse } from "next/server";

import { ApiFailure, UUID } from "@/lib/api-route";
import { confirmOrder, validWebhook } from "@/lib/billing";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

/*
 * Called by Razorpay. Subscribe to order.paid (payment.captured also works).
 * The event only says which order to look at: confirmOrder asks Razorpay
 * itself. A failure makes Razorpay try again later.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validWebhook(raw, request.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  try {
    const event = JSON.parse(raw);
    const payment = event.payload?.payment?.entity;

    if (event.event === "order.paid") {
      // We send our own order id as the Razorpay order's receipt.
      const id = event.payload?.order?.entity?.receipt;
      if (typeof id === "string" && UUID.test(id)) await confirmOrder(id);
    } else if (event.event === "payment.captured" || event.event === "payment.authorized") {
      const id = await orderFor(payment?.order_id);
      if (id) await confirmOrder(id);
    } else if (event.event === "refund.processed") {
      // Refunded in the Razorpay dashboard. A partial refund keeps access.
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

async function orderFor(rzpOrderId: unknown): Promise<string | null> {
  if (typeof rzpOrderId !== "string" || !/^order_\w{1,40}$/.test(rzpOrderId)) return null;
  const { data, error } = await createSupabaseAdminClient().from("orders").select("id").eq("rzp_order_id", rzpOrderId).maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}
