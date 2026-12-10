import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { ApiFailure, unwrap } from "@/lib/api-route";
import { notify } from "@/lib/notifications/notify";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { alertAdmins } from "@/lib/admin-alerts";

/*
 * Razorpay payment links. Off until RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and
 * RAZORPAY_WEBHOOK_SECRET are set. Card details never reach this site.
 */

export function paymentsEnabled(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_WEBHOOK_SECRET);
}

async function razorpay(path: string, body?: unknown, headers: Record<string, string> = {}) {
  if (!paymentsEnabled()) throw new ApiFailure("Payments are not available yet.", 503);
  // Fixed unless RAZORPAY_API_URL points tests at a stand-in.
  const response = await fetch(`${process.env.RAZORPAY_API_URL || "https://api.razorpay.com/v1"}${path}`, {
    method: body === undefined ? "GET" : "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
      "Content-Type": "application/json",
      ...headers,
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    console.error("[RAZORPAY]", path, response.status, (await response.text()).slice(0, 300));
    throw new ApiFailure("The payment service didn't accept the request. Please try again.", 502);
  }
  return response.json();
}

export type PaymentLink = {
  id: string;
  short_url: string;
  status: string;
  amount: number;
  amount_paid: number;
  currency: string;
  reference_id: string;
  payments: { payment_id: string; status: string; amount: number | string }[] | null;
};

export function createPaymentLink(order: { id: string; title: string; amount_paise: number }, returnTo: string): Promise<PaymentLink> {
  return razorpay("/payment_links", {
    amount: order.amount_paise,
    currency: "INR",
    reference_id: order.id,
    description: order.title,
    expire_by: Math.floor(Date.now() / 1000) + 3600,
    notify: { sms: false, email: false },
    reminder_enable: false,
    callback_url: returnTo,
    callback_method: "get",
  });
}

/** The payment that fully paid this order, or null. */
export function paidBy(link: PaymentLink, order: { id: string; link_id: string | null; amount_paise: number }): string | null {
  if (
    link.status !== "paid" ||
    link.id !== order.link_id ||
    link.reference_id !== order.id ||
    link.currency !== "INR" ||
    link.amount !== order.amount_paise ||
    link.amount_paid !== order.amount_paise
  ) {
    return null;
  }
  return link.payments?.find((payment) => payment.status === "captured")?.payment_id ?? null;
}

/**
 * Asks Razorpay whether an order is paid and grants access once. Neither the
 * browser's return address nor a webhook's contents are trusted for this.
 */
export async function confirmOrder(orderId: string): Promise<"paid" | "pending" | "refunded"> {
  const admin = createSupabaseAdminClient();
  const order = unwrap(
    await admin.from("orders").select("id, user_id, title, status, link_id, amount_paise").eq("id", orderId).maybeSingle(),
  );
  if (!order) throw new ApiFailure("Order not found.", 404);
  if (order.status !== "created") return order.status;
  if (!order.link_id) return "pending";

  const paymentId = paidBy(await razorpay(`/payment_links/${encodeURIComponent(order.link_id)}`), order);
  if (!paymentId) return "pending";

  const first = unwrap(await admin.rpc("mark_order_paid", { p_order_id: order.id, p_payment_id: paymentId }));
  if (first && order.user_id) {
    await notify({ userId: order.user_id, type: "system", title: "Payment received", message: `Your access to ${order.title} is ready.`, href: "/billing" });
  }
  if (first) await alertAdmins("payments", { title: "Payment received", body: `${rupees(order.amount_paise)} for ${order.title}`, url: "/business/payments" });
  return "paid";
}

export async function refundOrder(orderId: string) {
  const admin = createSupabaseAdminClient();
  const order = unwrap(await admin.from("orders").select("id, user_id, title, status, payment_id").eq("id", orderId).maybeSingle());
  if (!order) throw new ApiFailure("Order not found.", 404);
  if (order.status !== "paid" || !order.payment_id) throw new ApiFailure("Only a paid order can be refunded.", 400);

  // The same key twice gives the same refund.
  const refund = await razorpay(
    `/payments/${encodeURIComponent(order.payment_id)}/refund`,
    { speed: "normal" },
    { "X-Refund-Idempotency": `refund-${order.id}` },
  );
  if (refund.status === "failed") throw new ApiFailure("Razorpay could not refund this payment.", 502);
  unwrap(
    await admin
      .from("orders")
      .update({ status: "refunded", refund_id: refund.id, refunded_at: new Date().toISOString() })
      .eq("id", order.id)
      .eq("status", "paid"),
  );
  if (order.user_id) {
    await notify({ userId: order.user_id, type: "system", title: "Refund started", message: `Your payment for ${order.title} is being refunded.`, href: "/billing" });
  }
}

export function validWebhook(raw: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const rupees = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
