import { ApiFailure, idField, limitRate, readBody, unwrap, withUser } from "@/lib/api-route";
import { OPEN_ORDER_MS } from "@/lib/billing-format";
import { checkoutOptions, confirmOrder, paymentsEnabled, placeOrder, quote } from "@/lib/billing";
import { getMembership } from "@/lib/premium";

export const dynamic = "force-dynamic";

const COLUMNS =
  "id, title, amount_paise, list_paise, discount_paise, coupon_code, status, created_at, paid_at, access_until, payment_id, payment_method, receipt_no";

// GET: what I bought.
export async function GET() {
  return withUser("BILLING", async ({ admin, user }) => {
    const [orders, plus, premium] = await Promise.all([
      admin.from("orders").select(COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
      admin.rpc("has_plus", { p_user_id: user.id }),
      getMembership(user.id),
    ]);
    return { enabled: paymentsEnabled(), plus: Boolean(unwrap(plus)), premium, orders: unwrap(orders) ?? [] };
  }, { allowDuringMaintenance: true });
}

/*
 * POST { productId, code?, adult }: start paying.
 * Returns { orderId, checkout } for Razorpay's window, or { orderId, done: true }
 * when nothing is left to pay (a full coupon, or a payment that already arrived).
 */
export async function POST(request: Request) {
  return withUser("BILLING", async (context) => {
    const { admin, user } = context;
    if (!paymentsEnabled()) throw new ApiFailure("Payments are not available yet.", 503);
    const body = await readBody(request);
    if (body.adult !== true) throw new ApiFailure("An adult must make the payment.", 400);
    await limitRate(context, "billing_start", 10, 3600);

    const quoted = await quote(user.id, body.productId, body.code);
    const { product } = quoted;

    const mine =
      unwrap(
        await admin
          .from("orders")
          .select("id, status, rzp_order_id, amount_paise, coupon_code, access_until, created_at, title")
          .eq("user_id", user.id)
          .eq("product_id", product.id)
          .order("created_at", { ascending: false }),
      ) ?? [];
    if (mine.some((order) => order.status === "paid" && !order.access_until)) {
      throw new ApiFailure("You already own this.", 409);
    }

    // The same checkout again within half an hour: don't open a second order.
    const open = mine.find(
      (order) =>
        order.status === "created" &&
        order.rzp_order_id &&
        order.amount_paise === quoted.total &&
        (order.coupon_code ?? null) === (quoted.coupon?.code ?? null) &&
        Date.now() - Date.parse(order.created_at) < OPEN_ORDER_MS,
    );
    if (open) {
      // Paid already, but the webhook hasn't arrived: don't charge twice.
      if ((await confirmOrder(open.id)) === "paid") return { orderId: open.id, done: true };
      return { orderId: open.id, checkout: checkoutOptions(open, buyer(user)) };
    }

    const placed = await placeOrder(user.id, quoted);
    if (placed.free) return { orderId: placed.id, done: true };
    return {
      orderId: placed.id,
      checkout: checkoutOptions({ id: placed.id, rzp_order_id: placed.rzpOrderId, amount_paise: quoted.total, title: product.title }, buyer(user)),
    };
  });
}

// PATCH { orderId }: check whether my payment arrived.
export async function PATCH(request: Request) {
  return withUser("BILLING", async (context) => {
    const { admin, user } = context;
    const id = idField((await readBody(request)).orderId);
    await limitRate(context, "billing_check", 30, 600);
    const order = unwrap(await admin.from("orders").select("id").eq("id", id).eq("user_id", user.id).maybeSingle());
    if (!order) throw new ApiFailure("Order not found.", 404);
    return { status: await confirmOrder(order.id) };
  });
}

function buyer(user: { email?: string | null; user_metadata?: Record<string, unknown> }) {
  const name = user.user_metadata?.full_name;
  return { email: user.email, name: typeof name === "string" ? name.slice(0, 80) : "" };
}
