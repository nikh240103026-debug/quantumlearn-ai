import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { UUID } from "@/lib/api-route";
import { accessText, paymentMethod, receiptNumber, rupees } from "@/lib/billing-format";
import { signInPath } from "@/lib/return-to";
import { site } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipt", robots: { index: false } };

const date = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : "";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { data: { user } } = await (await createSupabaseServerClient()).auth.getUser();
  const { id } = await params;
  if (!user) redirect(signInPath(`/billing/${encodeURIComponent(id)}`));
  if (!UUID.test(id)) notFound();

  const admin = createSupabaseAdminClient();
  const [{ data: order }, { data: profile }] = await Promise.all([
    admin
      .from("orders")
      .select("id, title, days, amount_paise, list_paise, discount_paise, coupon_code, status, payment_id, payment_method, receipt_no, paid_at, access_until, refunded_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .in("status", ["paid", "refunded"])
      .maybeSingle(),
    admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  if (!order) notFound();

  const list = order.list_paise ?? order.amount_paise;
  const discount = order.discount_paise ?? 0;
  const refunded = order.status === "refunded";
  const details = [
    ["Paid on", date(order.paid_at)],
    ["Payment method", paymentMethod(order.payment_method)],
    ...(order.payment_id ? [["Payment ID", order.payment_id]] : []),
    ["Order", order.id],
    ...(refunded ? [["Refunded on", date(order.refunded_at)]] : []),
  ];

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-28 sm:px-6">
        <div className="ql-no-print flex items-center justify-between gap-4">
          <Link href="/billing" className="inline-flex items-center gap-2 text-sm text-white/55 transition hover:text-white">
            <ArrowLeft size={15} /> Payments
          </Link>
          <PrintButton />
        </div>

        <article className="ql-always-light ql-print-area mt-6 rounded-3xl bg-white p-7 text-slate-900 [print-color-adjust:exact] [-webkit-print-color-adjust:exact] sm:p-12">
          <header className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-lg font-semibold tracking-tight">{site.legalName}</p>
              <p className="mt-1 text-sm text-slate-500">{new URL(site.url).host}</p>
              <p className="text-sm text-slate-500">{site.supportEmail}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Receipt</p>
              <p className="mt-1 font-mono text-base font-semibold">{receiptNumber(order)}</p>
              <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] ${refunded ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"}`}>
                {refunded ? "Refunded" : "Paid"}
              </p>
            </div>
          </header>

          <section className="mt-10">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Billed to</h2>
            {profile?.full_name && <p className="mt-2 font-medium">{profile.full_name}</p>}
            <p className={profile?.full_name ? "text-sm text-slate-600" : "mt-2 font-medium"}>{user.email}</p>
          </section>

          <section className="mt-10 overflow-hidden rounded-2xl bg-slate-50">
            <div className="flex justify-between gap-4 bg-slate-100 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              <span>Item</span>
              <span>Amount</span>
            </div>
            <div className="flex justify-between gap-4 px-5 py-4">
              <div>
                <p className="font-medium">{order.title}</p>
                <p className="mt-0.5 text-sm text-slate-500">
                  {accessText(order.days)}
                  {order.access_until && !refunded && `, until ${date(order.access_until)}`}
                </p>
              </div>
              <span className="tabular-nums">{rupees(list)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between gap-4 px-5 pb-4 text-emerald-700">
                <span>Coupon {order.coupon_code}</span>
                <span className="tabular-nums">−{rupees(discount)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-4 bg-slate-100 px-5 py-4">
              <span className="font-semibold">Total paid</span>
              <span className="text-xl font-semibold tabular-nums">{rupees(order.amount_paise)}</span>
            </div>
          </section>

          <dl className="mt-10 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
            {details.map(([name, value]) => (
              <div key={name}>
                <dt className="text-slate-500">{name}</dt>
                <dd className="mt-0.5 break-all font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-12 text-xs leading-5 text-slate-500">
            This is a payment receipt, not a tax invoice. Payments are processed by Razorpay. For help with this payment,
            write to {site.supportEmail} with the receipt number.
          </p>
        </article>
      </div>
    </main>
  );
}
