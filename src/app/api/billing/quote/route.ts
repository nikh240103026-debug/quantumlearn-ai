import { ApiFailure, limitRate, readBody, withUser } from "@/lib/api-route";
import { paymentsEnabled, quote } from "@/lib/billing";

export const dynamic = "force-dynamic";

// POST { productId, code }: the price with this coupon. Starts nothing.
export async function POST(request: Request) {
  return withUser("BILLING_QUOTE", async (context) => {
    if (!paymentsEnabled()) throw new ApiFailure("Payments are not available yet.", 503);
    const body = await readBody(request);
    // Enough for typos, too few to guess codes.
    await limitRate(context, "billing_quote", 20, 600);
    const { coupon, list, discount, total } = await quote(context.user.id, body.productId, body.code);
    return { coupon: coupon && { code: coupon.code, label: coupon.label }, list, discount, total };
  });
}
