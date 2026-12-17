import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, dateField, idField, readBody, unwrap, wholeNumber, withAdmin } from "@/lib/api-route";
import { normalizeCode } from "@/lib/billing-format";

export const dynamic = "force-dynamic";

const COLUMNS = "id, code, percent_off, amount_off_paise, product_id, max_uses, ends_at, active, note, created_at";

// GET: every coupon with how often it was used, and the products it can be for.
export async function GET() {
  return withAdmin("ADMIN_COUPONS", async ({ adminSupabase: db }) => {
    const [coupons, products, used] = await Promise.all([
      db.from("coupons").select(COLUMNS).order("created_at", { ascending: false }),
      db.from("products").select("id, title").order("created_at"),
      db.from("orders").select("coupon_id, discount_paise").not("coupon_id", "is", null).in("status", ["paid", "refunded"]).limit(20000),
    ]);
    const uses = new Map<string, { uses: number; discount: number }>();
    for (const order of unwrap(used) ?? []) {
      const total = uses.get(order.coupon_id) ?? { uses: 0, discount: 0 };
      uses.set(order.coupon_id, { uses: total.uses + 1, discount: total.discount + (order.discount_paise ?? 0) });
    }
    return {
      products: unwrap(products) ?? [],
      coupons: (unwrap(coupons) ?? []).map((coupon) => ({
        ...coupon,
        uses: uses.get(coupon.id)?.uses ?? 0,
        discount_given_paise: uses.get(coupon.id)?.discount ?? 0,
      })),
    };
  });
}

/*
 * POST { code, kind: "percent" | "amount", value, productId?, maxUses?, lastDay?, note? }
 * makes a coupon that works straight away. lastDay is YYYY-MM-DD, India time.
 */
export async function POST(request: Request) {
  return withAdmin("ADMIN_COUPONS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const code = normalizeCode(body.code);
    if (!code) throw new ApiFailure("A code is 3 to 24 letters, numbers, - or _, starting with a letter or number.", 400);
    const percent = body.kind === "percent";
    const lastDay = dateField(body.lastDay);
    const endsAt = lastDay ? `${lastDay}T23:59:59.999+05:30` : null;
    if (endsAt && Date.parse(endsAt) <= Date.now()) throw new ApiFailure("The last day has already passed.", 400);
    if (body.productId) {
      const product = unwrap(await db.from("products").select("id").eq("id", idField(body.productId)).maybeSingle());
      if (!product) throw new ApiFailure("That product no longer exists.", 400);
    }

    const row = {
      code,
      percent_off: percent ? wholeNumber(body.value, "Percent off", 1, 100) : null,
      amount_off_paise: percent ? null : wholeNumber(body.value, "Rupees off", 1, 500_000) * 100,
      product_id: body.productId ? String(body.productId) : null,
      max_uses: body.maxUses === undefined || body.maxUses === null || body.maxUses === "" ? null : wholeNumber(body.maxUses, "Uses", 1, 1_000_000),
      ends_at: endsAt,
      note: typeof body.note === "string" ? body.note.trim().slice(0, 200) : "",
    };
    const { data, error } = await db.from("coupons").insert(row).select("id").single();
    if (error?.code === "23505") throw new ApiFailure("A coupon with that code already exists.", 409);
    if (error) throw error;
    await writeAdminAuditLog({ supabase, action: "coupon.created", resourceType: "coupon", resourceId: data.id, newData: row });
    return { id: data.id };
  });
}

// PATCH { id, active }: switch a coupon on or off. Used codes stay on old receipts.
export async function PATCH(request: Request) {
  return withAdmin("ADMIN_COUPONS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const id = idField(body.id);
    const active = body.active === true;
    const updated = unwrap(await db.from("coupons").update({ active }).eq("id", id).select("id"));
    if (!updated?.length) throw new ApiFailure("Coupon not found.", 404);
    await writeAdminAuditLog({ supabase, action: active ? "coupon.activated" : "coupon.deactivated", resourceType: "coupon", resourceId: id });
  });
}
