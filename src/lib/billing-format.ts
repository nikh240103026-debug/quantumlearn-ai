/*
 * Prices, coupons and receipts: plain functions shared by the server, the
 * browser and the tests. Money is always counted in paise.
 */

/** Razorpay's smallest payment. A price below it after a coupon becomes free. */
export const MIN_PAYMENT_PAISE = 100;

/** How long an unpaid checkout is reused, and holds a limited coupon. Matches create_order. */
export const OPEN_ORDER_MS = 30 * 60 * 1000;

const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** ₹1,999.00: for receipts and order lists. */
export const rupees = (paise: number) => exact.format(paise / 100);

/** ₹1,999 (paise only when there are some): for price tags. */
export const price = (paise: number) => (paise % 100 ? exact : whole).format(paise / 100);

export type CouponRule = {
  code: string;
  percent_off: number | null;
  amount_off_paise: number | null;
  product_id: string | null;
  ends_at: string | null;
  active: boolean;
};

export type CouponProblem = "invalid" | "other_product" | "ended" | "already_used" | "used_up";

export const COUPON_MESSAGES: Record<CouponProblem, string> = {
  invalid: "That code isn't valid.",
  other_product: "That code is for something else.",
  ended: "That code has expired.",
  already_used: "You've already used that code.",
  used_up: "That code has been used up.",
};

const CODE = /^[A-Z0-9][A-Z0-9_-]{2,23}$/;

/** "  welcome 20 " → "WELCOME20". Null if it can't be a code. */
export function normalizeCode(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const code = text.replace(/\s+/g, "").toUpperCase();
  return CODE.test(code) ? code : null;
}

/** Why this coupon can't be used for this product now, or null if it can. Limits are checked in the database. */
export function couponProblem(coupon: CouponRule | null, productId: string, now: Date): CouponProblem | null {
  if (!coupon || !coupon.active) return "invalid";
  if (coupon.product_id && coupon.product_id !== productId) return "other_product";
  if (coupon.ends_at && Date.parse(coupon.ends_at) <= now.getTime()) return "ended";
  return null;
}

/**
 * The discount and what is left to pay. Percent discounts round down to whole
 * rupees, so prices stay round. What is left is either nothing or at least
 * Razorpay's smallest payment.
 */
export function priceWith(listPaise: number, coupon?: Pick<CouponRule, "percent_off" | "amount_off_paise"> | null) {
  let discount = 0;
  if (coupon?.amount_off_paise) discount = coupon.amount_off_paise;
  else if (coupon?.percent_off) discount = Math.floor((listPaise * coupon.percent_off) / 100 / 100) * 100;
  discount = Math.min(Math.max(discount, 0), listPaise);
  if (listPaise - discount < MIN_PAYMENT_PAISE) discount = listPaise;
  return { discount, total: listPaise - discount };
}

/** "20% off" or "₹100 off". */
export function couponLabel(coupon: Pick<CouponRule, "percent_off" | "amount_off_paise">): string {
  return coupon.percent_off ? `${coupon.percent_off}% off` : `${price(coupon.amount_off_paise ?? 0)} off`;
}

/** QL-2026-000042, from the receipt number and the payment date. */
export function receiptNumber(order: { id: string; receipt_no?: number | null; paid_at?: string | null }): string {
  if (!order.receipt_no) return order.id.slice(0, 8).toUpperCase();
  const year = order.paid_at ? new Date(order.paid_at).getFullYear() : new Date().getFullYear();
  return `QL-${year}-${String(order.receipt_no).padStart(6, "0")}`;
}

const METHODS: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Netbanking",
  wallet: "Wallet",
  emi: "EMI",
  paylater: "Pay later",
  coupon: "Coupon (free)",
};

export const paymentMethod = (method: string | null | undefined) => (method ? METHODS[method] ?? method : "Razorpay");

/** How long the access lasts, in words. */
export const accessText = (days: number | null) =>
  days === null ? "Yours to keep" : days % 365 === 0 ? `${days / 365} year${days === 365 ? "" : "s"} of access` : `${days} days of access`;
