import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, idField, readBody, textField, unwrap, wholeNumber, withAdmin } from "@/lib/api-route";
import { paymentsEnabled, refundOrder } from "@/lib/billing";

export const dynamic = "force-dynamic";

// GET: products and the newest orders.
export async function GET() {
  return withAdmin("ADMIN_PAYMENTS", async ({ adminSupabase: db }) => {
    const [products, orders, courses] = await Promise.all([
      db.from("products").select("*").order("created_at"),
      db.from("orders").select("id, user_id, title, amount_paise, list_paise, discount_paise, coupon_code, status, payment_id, payment_method, created_at").neq("status", "created").order("created_at", { ascending: false }).limit(200),
      db.from("courses").select("id, title").order("title"),
    ]);
    const list = unwrap(orders) ?? [];
    const ids = [...new Set(list.map((order) => order.user_id).filter(Boolean))];
    const people = ids.length ? unwrap(await db.from("profiles").select("id, full_name").in("id", ids)) ?? [] : [];
    const names = new Map(people.map((person) => [person.id, person.full_name]));
    return {
      enabled: paymentsEnabled(),
      products: unwrap(products) ?? [],
      courses: unwrap(courses) ?? [],
      orders: list.map((order) => ({ ...order, name: order.user_id ? names.get(order.user_id) || "Learner" : "Deleted account" })),
    };
  });
}

// POST: a new product, not for sale yet.
export async function POST(request: Request) {
  return withAdmin("ADMIN_PAYMENTS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);
    const kind = ["course", "masterclass", "premium", "pro"].includes(String(body.kind)) ? String(body.kind) : "plus";
    if ((kind === "plus" || kind === "premium" || kind === "pro") && !body.days) throw new ApiFailure("Plans need a number of days, such as 30.", 400);
    const row = {
      kind,
      course_id: kind === "course" ? idField(body.courseId) : null,
      title: textField(body.title, "Title", 100),
      description: typeof body.description === "string" ? body.description.trim().slice(0, 500) : "",
      amount_paise: wholeNumber(body.rupees, "Price in rupees", 1, 500_000) * 100,
      days: body.days ? wholeNumber(body.days, "Days", 1, 3660) : null,
    };
    const created = unwrap(await db.from("products").insert(row).select("id").single());
    await writeAdminAuditLog({ supabase, action: "product.created", resourceType: "product", resourceId: created?.id, newData: row });
  });
}

// PATCH { id, active } puts a product on or off sale. PATCH { refund } refunds an order
// (or, for one made free by a coupon, ends its access) and says { result: "refunded" | "ended" }.
export async function PATCH(request: Request) {
  return withAdmin("ADMIN_PAYMENTS", async ({ adminSupabase: db, supabase }) => {
    const body = await readBody(request);

    if (body.refund) {
      const id = idField(body.refund);
      // "ended": a free coupon order, so only the access ends.
      const result = await refundOrder(id);
      await writeAdminAuditLog({ supabase, action: result === "ended" ? "order.access_ended" : "order.refunded", resourceType: "order", resourceId: id });
      return { result };
    }

    const id = idField(body.id);
    const active = body.active === true;
    const product = unwrap(await db.from("products").select("kind").eq("id", id).maybeSingle());
    if (!product) throw new ApiFailure("Product not found.", 404);
    if (active) {
      if (!paymentsEnabled()) throw new ApiFailure("Add the Razorpay settings first.", 400);
      if (product.kind === "course" && !unwrap(await db.rpc("lessons_are_protected"))) {
        throw new ApiFailure("Lessons can still be read by everyone in the database. Turn on row level security for lessons and run the migration again.", 400);
      }
    }
    unwrap(await db.from("products").update({ active, ...(active && { activated_at: new Date().toISOString() }) }).eq("id", id));
    await writeAdminAuditLog({ supabase, action: active ? "product.activated" : "product.deactivated", resourceType: "product", resourceId: id });
  });
}
