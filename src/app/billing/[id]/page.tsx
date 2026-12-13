import { notFound, redirect } from "next/navigation";

import { card, PlainPage } from "@/components/ui/Plain";
import { UUID } from "@/lib/api-route";
import { rupees } from "@/lib/billing";
import { site } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import { PrintButton } from "./PrintButton";
import { signInPath } from "@/lib/return-to";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipt", robots: { index: false } };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { data: { user } } = await (await createSupabaseServerClient()).auth.getUser();
  const { id } = await params;
  if (!user) redirect(signInPath(`/billing/${encodeURIComponent(id)}`));
  if (!UUID.test(id)) notFound();

  const { data: order } = await createSupabaseAdminClient()
    .from("orders")
    .select("id, title, amount_paise, status, payment_id, paid_at, refunded_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .in("status", ["paid", "refunded"])
    .maybeSingle();
  if (!order) notFound();

  const rows = [
    ["Seller", site.legalName],
    ["Bought by", user.email ?? ""],
    ["Item", order.title],
    ["Amount", rupees(order.amount_paise)],
    ["Paid on", order.paid_at ? new Date(order.paid_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : ""],
    ["Payment ID", order.payment_id ?? ""],
    ["Order", order.id],
    ...(order.status === "refunded" ? [["Refunded", new Date(order.refunded_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })]] : []),
  ];

  return (
    <PlainPage title="Receipt" intro="This is a payment receipt, not a tax invoice.">
      <dl className={`${card} space-y-4 text-sm`}>
        {rows.map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-2">
            <dt className="text-white/65">{name}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <PrintButton />
    </PlainPage>
  );
}
