import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { ApiFailure, idField, unwrap } from "@/lib/api-route";
import {
  COUPON_MESSAGES,
  couponLabel,
  couponProblem,
  normalizeCode,
  priceWith,
  rupees,
  type CouponProblem,
} from "@/lib/billing-format";
import { notify } from "@/lib/notifications/notify";
import { site } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { alertAdmins } from "@/lib/admin-alerts";

export { rupees } from "@/lib/billing-format";

/*
 * Razorpay Standard Checkout: the server opens a Razorpay order, the learner
 * pays in Razorpay's window on our page, and access is granted only after
 * Razorpay itself says the order is paid. Off until RAZORPAY_KEY_ID,
 * RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are set. Card and UPI
 * details never reach this site.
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

export type RazorpayPayment = {
  id: string;
  order_id: string | null;
  status: string;
  amount: number;
  currency: string;
  method?: string | null;
};

/** The payment that pays this order in full: captured, or authorized and still to capture. */
export function paymentFor(
  payments: RazorpayPayment[] | null | undefined,
  order: { rzp_order_id: string | null; amount_paise: number },
): RazorpayPayment | null {
  if (!order.rzp_order_id) return null;
  const full = (payments ?? []).filter(
    (payment) => payment.order_id === order.rzp_order_id && payment.currency === "INR" && payment.amount === order.amount_paise,
  );
  return full.find((payment) => payment.status === "captured") ?? full.find((payment) => payment.status === "authorized") ?? null;
}

// Accounts set to capture by hand leave payments "authorized"; Razorpay
// returns them by itself if they are never captured.
async function capture(payment: RazorpayPayment): Promise<RazorpayPayment | null> {
  const path = `/payments/${encodeURIComponent(payment.id)}`;
  try {
    return await razorpay(`${path}/capture`, { amount: payment.amount, currency: "INR" });
  } catch {
    // Captured meanwhile, by the webhook or the learner's page.
    const fresh: RazorpayPayment = await razorpay(path);
    return fresh.status === "captured" ? fresh : null;
  }
}

type PaidOrder = { id: string; user_id: string | null; title: string; amount_paise: number; coupon_code?: string | null };

/** Grants access once, then tells the learner and the admins. */
async function grant(order: PaidOrder, paymentId: string | null, method: string | null) {
  const admin = createSupabaseAdminClient();
  const first = unwrap(await admin.rpc("mark_order_paid", { p_order_id: order.id, p_payment_id: paymentId }));
  if (!first) return;
  if (method) {
    const { error } = await admin.from("orders").update({ payment_method: method }).eq("id", order.id);
    if (error) console.error("[BILLING] method:", error);
  }
  if (order.user_id) {
    await notify({ userId: order.user_id, type: "system", title: "Payment received", message: `Your access to ${order.title} is ready.`, href: "/billing" });
  }
  await alertAdmins("payments", {
    title: order.amount_paise ? "Payment received" : "Coupon used",
    body: order.amount_paise
      ? `${rupees(order.amount_paise)} for ${order.title}${order.coupon_code ? ` (${order.coupon_code})` : ""}`
      : `${order.title} for free with ${order.coupon_code ?? "a coupon"}`,
    url: "/business/payments",
  });
}

/**
 * Asks Razorpay whether an order is paid and grants access once. Neither the
 * learner's browser nor a webhook's contents are trusted for this.
 */
export async function confirmOrder(orderId: string): Promise<"paid" | "pending" | "refunded"> {
  const admin = createSupabaseAdminClient();
  const order = unwrap(
    await admin
      .from("orders")
      .select("id, user_id, title, status, rzp_order_id, amount_paise, coupon_code")
      .eq("id", orderId)
      .maybeSingle(),
  );
  if (!order) throw new ApiFailure("Order not found.", 404);
  if (order.status !== "created") return order.status;
  if (!order.rzp_order_id) return "pending";

  const list = await razorpay(`/orders/${encodeURIComponent(order.rzp_order_id)}/payments`);
  let payment = paymentFor(list?.items, order);
  if (payment?.status === "authorized") payment = await capture(payment);
  if (payment?.status !== "captured") return "pending";

  await grant(order, payment.id, payment.method ?? null);
  return "paid";
}

// ------------------------------------------------------------------ checkout

export type Quote = {
  product: { id: string; kind: string; course_id: string | null; title: string; amount_paise: number; days: number | null };
  coupon: { id: string; code: string; label: string } | null;
  list: number;
  discount: number;
  total: number;
};

async function createOrder(userId: string, quote: Quote, dryRun: boolean): Promise<string | null> {
  const result = unwrap(
    await createSupabaseAdminClient().rpc("create_order", {
      p_user_id: userId,
      p_product_id: quote.product.id,
      p_coupon_id: quote.coupon?.id ?? null,
      p_discount_paise: quote.discount,
      p_dry_run: dryRun,
    }),
  ) as { id?: string | null; error?: string } | null;
  if (result?.error === "not_for_sale") throw new ApiFailure("This is no longer for sale.", 404);
  if (result?.error) throw new ApiFailure(COUPON_MESSAGES[result.error as CouponProblem] ?? COUPON_MESSAGES.invalid, 400);
  return result?.id ?? null;
}

/** The price of a product for this learner, with a coupon if one is given. Throws a learner-facing message if the coupon can't be used. */
export async function quote(userId: string, productId: unknown, code: unknown): Promise<Quote> {
  const admin = createSupabaseAdminClient();
  const product = unwrap(
    await admin
      .from("products")
      .select("id, kind, course_id, title, amount_paise, days")
      .eq("id", idField(productId))
      .eq("active", true)
      .maybeSingle(),
  );
  if (!product) throw new ApiFailure("This is no longer for sale.", 404);

  let coupon: Quote["coupon"] = null;
  let rule = null;
  if (typeof code === "string" && code.trim()) {
    const normal = normalizeCode(code);
    rule = normal
      ? unwrap(
          await admin
            .from("coupons")
            .select("id, code, percent_off, amount_off_paise, product_id, ends_at, active")
            .eq("code", normal)
            .maybeSingle(),
        )
      : null;
    const problem = couponProblem(rule, product.id, new Date());
    if (problem || !rule) throw new ApiFailure(COUPON_MESSAGES[problem ?? "invalid"], 400);
    coupon = { id: rule.id, code: rule.code, label: couponLabel(rule) };
  }

  const { discount, total } = priceWith(product.amount_paise, rule);
  const result: Quote = { product, coupon, list: product.amount_paise, discount, total };
  // Checks the coupon's limits without starting anything.
  await createOrder(userId, result, true);
  return result;
}

/**
 * Starts an order for this quote. A coupon that covers the whole price gives
 * access straight away; otherwise Razorpay opens an order to pay.
 */
export async function placeOrder(userId: string, quoted: Quote): Promise<{ id: string; free: true } | { id: string; free: false; rzpOrderId: string }> {
  const id = await createOrder(userId, quoted, false);
  if (!id) throw new Error("create_order returned no id");

  if (quoted.total === 0) {
    await grant({ id, user_id: userId, title: quoted.product.title, amount_paise: 0, coupon_code: quoted.coupon?.code }, null, "coupon");
    return { id, free: true };
  }

  const admin = createSupabaseAdminClient();
  try {
    const opened = await razorpay("/orders", {
      amount: quoted.total,
      currency: "INR",
      receipt: id,
      notes: { order_id: id },
    });
    unwrap(await admin.from("orders").update({ rzp_order_id: opened.id }).eq("id", id));
    return { id, free: false, rzpOrderId: String(opened.id) };
  } catch (error) {
    // Nothing was charged: drop the order so it doesn't hold the coupon.
    await admin.from("orders").delete().eq("id", id).eq("status", "created");
    throw error;
  }
}

/** What Razorpay's window needs. The key id is public by design; the secret never leaves the server. */
export function checkoutOptions(
  order: { id: string; rzp_order_id: string; amount_paise: number; title: string },
  buyer: { email?: string | null; name?: string | null },
) {
  return {
    key: String(process.env.RAZORPAY_KEY_ID),
    order_id: order.rzp_order_id,
    amount: order.amount_paise,
    currency: "INR",
    name: site.name,
    description: order.title,
    prefill: { email: buyer.email ?? "", name: buyer.name ?? "" },
    notes: { order_id: order.id },
  };
}

export async function refundOrder(orderId: string): Promise<"refunded" | "ended"> {
  const admin = createSupabaseAdminClient();
  const order = unwrap(await admin.from("orders").select("id, user_id, title, status, payment_id, amount_paise").eq("id", orderId).maybeSingle());
  if (!order) throw new ApiFailure("Order not found.", 404);
  if (order.status !== "paid") throw new ApiFailure("Only a paid order can be refunded.", 400);

  // Free with a coupon: there is no money to send back, so the access just ends.
  if (!order.payment_id) {
    unwrap(await admin.from("orders").update({ status: "refunded", refunded_at: new Date().toISOString() }).eq("id", order.id).eq("status", "paid"));
    return "ended";
  }

  // The same key twice gives the same refund.
  const refund = await razorpay(
    `/payments/${encodeURIComponent(order.payment_id)}/refund`,
    { speed: "normal" },
    { "X-Refund-Idempotency": `refund-${order.id}` },
  ).catch(async (error: unknown) => {
    // Razorpay pays refunds out of our balance and keeps its fee, so a refund can be
    // bigger than what is there. Its answer then is only "invalid request sent".
    const balance: { balance?: number } | null = await razorpay("/balance").catch(() => null);
    if (typeof balance?.balance === "number" && balance.balance < order.amount_paise) {
      throw new ApiFailure(
        `Your Razorpay balance (${rupees(balance.balance)}) is less than this refund (${rupees(order.amount_paise)}). Wait for more payments to come in, or top up your balance in the Razorpay dashboard, then try again.`,
        409,
      );
    }
    throw error;
  });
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
  return "refunded";
}

export function validWebhook(raw: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
