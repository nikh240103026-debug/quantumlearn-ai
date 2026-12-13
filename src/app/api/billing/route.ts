import { ApiFailure, idField, limitRate, readBody, unwrap, withUser } from "@/lib/api-route";
import { confirmOrder, createPaymentLink, paymentsEnabled } from "@/lib/billing";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

const REUSE_MS = 40 * 60 * 1000;
const COLUMNS = "id, title, amount_paise, status, created_at, paid_at, access_until, payment_id";

// GET: what I bought.
export async function GET() {
  return withUser("BILLING", async ({ admin, user }) => {
    const [orders, plus] = await Promise.all([
      admin.from("orders").select(COLUMNS).eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
      admin.rpc("has_plus", { p_user_id: user.id }),
    ]);
    return { enabled: paymentsEnabled(), plus: Boolean(unwrap(plus)), orders: unwrap(orders) ?? [] };
  }, { allowDuringMaintenance: true });
}

// POST { productId, adult }: start paying. Returns Razorpay's payment page.
export async function POST(request: Request) {
  return withUser("BILLING", async (context) => {
    const { admin, user } = context;
    if (!paymentsEnabled()) throw new ApiFailure("Payments are not available yet.", 503);
    const body = await readBody(request);
    if (body.adult !== true) throw new ApiFailure("An adult must make the payment.", 400);
    await limitRate(context, "billing_start", 10, 3600);

    const product = unwrap(
      await admin
        .from("products")
        .select("id, kind, course_id, title, amount_paise, days")
        .eq("id", idField(body.productId))
        .eq("active", true)
        .maybeSingle(),
    );
    if (!product) throw new ApiFailure("This is no longer for sale.", 404);

    const mine =
      unwrap(
        await admin
          .from("orders")
          .select("id, status, link_url, amount_paise, access_until, created_at")
          .eq("user_id", user.id)
          .eq("product_id", product.id)
          .order("created_at", { ascending: false }),
      ) ?? [];
    if (mine.some((order) => order.status === "paid" && !order.access_until)) {
      throw new ApiFailure("You already own this.", 409);
    }
    const open = mine.find(
      (order) =>
        order.status === "created" &&
        order.link_url &&
        order.amount_paise === product.amount_paise &&
        Date.now() - Date.parse(order.created_at) < REUSE_MS,
    );
    if (open) {
      // Paid already, but the webhook hasn't arrived: don't charge twice.
      if ((await confirmOrder(open.id)) === "paid") return { url: `/billing?order=${open.id}` };
      return { url: open.link_url };
    }

    const { id: product_id, ...snapshot } = product;
    const order = unwrap(
      await admin.from("orders").insert({ user_id: user.id, product_id, ...snapshot }).select("id").single(),
    )!;
    const link = await createPaymentLink({ ...product, id: order.id }, `${site.url}/billing?order=${order.id}`);
    unwrap(await admin.from("orders").update({ link_id: link.id, link_url: link.short_url }).eq("id", order.id));
    return { url: link.short_url };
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
