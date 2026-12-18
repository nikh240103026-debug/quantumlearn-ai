"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, Crown, Loader2, Receipt, Sparkles, Tag } from "lucide-react";

import { Problem } from "@/components/ui/Plain";
import { callApi, useApi } from "@/components/ui/useApi";
import { price, rupees } from "@/lib/billing-format";
import { AI_PER_DAY, KINDS } from "@/lib/premium-catalog";

type Order = {
  id: string;
  title: string;
  amount_paise: number;
  discount_paise: number | null;
  coupon_code: string | null;
  status: "created" | "paid" | "refunded";
  created_at: string;
  paid_at: string | null;
  access_until: string | null;
  payment_id: string | null;
};
type Billing = { enabled: boolean; plus: boolean; premium?: { tier: "premium" | "pro" | null; until: string | null }; orders: Order[] };

const STATUS: Record<Order["status"], { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-emerald-500/15 text-emerald-300" },
  created: { label: "Not paid", className: "bg-amber-500/15 text-amber-200" },
  refunded: { label: "Refunded", className: "bg-white/[.08] text-white/60" },
};
const day = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Orders() {
  const [version, setVersion] = useState(0);
  const { data, problem } = useApi<Billing>(`/api/billing?v=${version}`);
  const returned = useSearchParams().get("order");
  const [notice, setNotice] = useState<{ tone: "good" | "wait"; text: string } | null>(null);
  const [failure, setFailure] = useState("");
  const [checking, setChecking] = useState("");

  async function check(orderId: string) {
    setChecking(orderId);
    setFailure("");
    try {
      const { status } = await callApi<{ status: string }>("/api/billing", "PATCH", { orderId });
      setNotice(
        status === "paid"
          ? { tone: "good", text: "Payment received. Thank you!" }
          : status === "pending"
            ? { tone: "wait", text: "The payment hasn't arrived yet. This can take a few minutes. You won't be charged twice." }
            : null,
      );
      setVersion((value) => value + 1);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to check the payment.");
    } finally {
      setChecking("");
    }
  }

  // Sent here to check one payment, e.g. from a notification or the checkout.
  useEffect(() => {
    if (!returned) return;
    const timer = setTimeout(() => void check(returned), 0);
    return () => clearTimeout(timer);
  }, [returned]);

  const paid = data?.orders.filter((order) => order.status === "paid") ?? [];
  const tier = data?.premium?.tier ?? null;

  return (
    <div className="space-y-6">
      <Problem>{failure || problem}</Problem>
      {notice && (
        <p role="status" className={`flex items-center gap-3 rounded-2xl p-4 text-sm ${notice.tone === "good" ? "bg-emerald-500/10 text-emerald-100" : "bg-amber-500/10 text-amber-100"}`}>
          {notice.tone === "good" ? <Check size={18} className="shrink-0 text-emerald-300" /> : <Loader2 size={18} className="shrink-0 animate-spin text-amber-300" />}
          {notice.text}
        </p>
      )}

      {data && (
        <section
          className={`flex flex-wrap items-center justify-between gap-5 rounded-3xl p-6 sm:p-7 ${
            tier === "pro"
              ? "bg-gradient-to-br from-fuchsia-500/20 via-violet-500/10 to-amber-500/15"
              : tier
                ? "bg-gradient-to-br from-amber-500/20 via-amber-400/[.07] to-white/[.04]"
                : data.plus
                  ? "bg-blue-500/15"
                  : "bg-white/[.04]"
          }`}
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Your plan</p>
            <h2 className="mt-2 flex items-center gap-3 text-3xl font-semibold tracking-tight">
              {tier ? (
                <><Crown size={24} className={tier === "pro" ? "text-fuchsia-200" : "text-amber-300"} /> {KINDS[tier].label}</>
              ) : data.plus ? (
                <><Sparkles size={24} className="text-blue-300" /> Plus</>
              ) : (
                "Free"
              )}
            </h2>
            <p className="mt-2 text-sm text-white/60">
              {tier
                ? `${data.premium?.until ? `Until ${day(data.premium.until)}: ` : ""}the whole Masterclass, every paid course and ${AI_PER_DAY[tier]} AI messages a day. Nothing renews by itself.`
                : data.plus
                  ? "You have a higher daily AI limit."
                  : "Nothing renews by itself."}
              {paid.length > 0 && ` ${paid.length} ${paid.length === 1 ? "payment" : "payments"}, ${price(paid.reduce((sum, order) => sum + order.amount_paise, 0))} in total.`}
            </p>
          </div>
          <Link href="/pricing" className="inline-flex items-center gap-2 rounded-xl bg-white/[.08] px-5 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/[.14]">
            See pricing <ArrowRight size={15} />
          </Link>
        </section>
      )}

      {!data && !problem && (
        <div className="space-y-3" aria-hidden>
          {[0, 1].map((key) => <div key={key} className="h-24 animate-pulse rounded-2xl bg-white/[.04]" />)}
        </div>
      )}

      {data?.orders.length === 0 && (
        <p className="rounded-3xl bg-white/[.03] p-10 text-center text-sm text-white/55">No payments yet.</p>
      )}

      {data && data.orders.length > 0 && (
        <section aria-label="Payments">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Payments</h2>
          <ul className="mt-3 space-y-2">
            {data.orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/[.04] p-5">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {order.title}
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS[order.status].className}`}>{STATUS[order.status].label}</span>
                  </p>
                  <p className="mt-1 text-sm text-white/60">
                    {rupees(order.amount_paise)} · {day(order.paid_at ?? order.created_at)}
                    {order.status === "paid" && order.access_until && ` · access until ${day(order.access_until)}`}
                  </p>
                  {order.coupon_code && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-300/85">
                      <Tag size={12} /> {order.coupon_code}{order.discount_paise ? `: saved ${price(order.discount_paise)}` : ""}
                    </p>
                  )}
                </div>
                {order.status === "created" ? (
                  <button
                    type="button"
                    disabled={Boolean(checking)}
                    onClick={() => void check(order.id)}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
                  >
                    {checking === order.id && <Loader2 size={15} className="animate-spin" />}
                    Check payment
                  </button>
                ) : (
                  <Link href={`/billing/${order.id}`} className="inline-flex items-center gap-2 rounded-xl bg-white/[.07] px-4 py-2.5 text-sm text-white/80 transition hover:bg-white/[.13]">
                    <Receipt size={15} /> Receipt
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="px-1 text-xs leading-5 text-white/45">
        A problem with a payment, or a refund? <Link href="/support" className="font-semibold text-blue-300 hover:text-blue-200">Contact support</Link> with
        the receipt number.
      </p>
    </div>
  );
}

export default function BillingPage() {
  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-28 sm:px-6">
        <h1 className="text-4xl font-semibold tracking-[-0.04em]">Payments</h1>
        <p className="mt-3 text-base text-white/60">Your plan, what you bought and your receipts.</p>
        <div className="mt-10">
          <Suspense><Orders /></Suspense>
        </div>
      </div>
    </main>
  );
}
