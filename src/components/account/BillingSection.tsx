"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Crown, Loader2 } from "lucide-react";

import { callApi } from "@/components/ui/useApi";
import type { AccountOrder } from "@/lib/account/types";
import { AI_PER_DAY, KINDS } from "@/lib/premium-catalog";

import { useAccount } from "./context";
import { Badge, Card, fullDate, linkButton, primaryButton, quietButton, Row, useToast } from "./ui";

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

const STATUS: Record<AccountOrder["status"], { label: string; tone: "good" | "warn" | "muted" }> = {
  paid: { label: "Paid", tone: "good" },
  created: { label: "Not paid", tone: "warn" },
  refunded: { label: "Refunded", tone: "muted" },
};

const PAGE = 6;

export function BillingSection() {
  const { account, refresh } = useAccount();
  const toast = useToast();
  const { plus, plusUntil, orders, paymentsEnabled, premium } = account.billing;
  const tier = premium?.tier ?? null;
  const [checking, setChecking] = useState("");
  const [shown, setShown] = useState(PAGE);

  const paid = orders.filter((order) => order.status === "paid");
  const spent = paid.reduce((total, order) => total + order.amount_paise, 0);

  async function check(id: string) {
    setChecking(id);
    try {
      const { status } = await callApi<{ status: string }>("/api/billing", "PATCH", { orderId: id });
      await refresh();
      if (status === "paid") toast.success("Payment received. Thank you!");
      else if (status === "refunded") toast.success("This payment was refunded.");
      else toast.error("The payment hasn't arrived yet. This can take a few minutes.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to check the payment.");
    } finally {
      setChecking("");
    }
  }

  return (
    <>
      <section
        className={`rounded-2xl p-5 sm:p-6 ${
          tier === "pro"
            ? "bg-gradient-to-br from-fuchsia-500/20 via-violet-500/10 to-amber-500/15"
            : tier
              ? "bg-gradient-to-br from-amber-500/20 via-amber-400/[.07] to-white/[.04]"
              : plus
                ? "bg-blue-500/15"
                : "bg-white/[.04]"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Your plan</p>
            <h3 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight">
              {tier && <Crown size={26} className={tier === "pro" ? "text-fuchsia-200" : "text-amber-300"} aria-hidden="true" />}
              {tier ? KINDS[tier].label : plus ? "Plus" : "Free"}
              {(tier || plus) && <Badge tone="good"><Check size={12} strokeWidth={3} />Active</Badge>}
            </h3>
            <p className="mt-2 text-sm leading-6 text-white/60">
              {tier
                ? `${premium.until ? `Until ${fullDate(premium.until)}: t` : "T"}he whole Masterclass, every paid course and ${AI_PER_DAY[tier]} AI messages a day. It ends by itself: nothing renews and no card is kept. Buy again any time to add 30 more days.`
                : plus
                  ? plusUntil
                    ? `Your higher daily AI limit lasts until ${fullDate(plusUntil)}. It ends by itself: nothing renews and no card is kept.`
                    : "You have a higher daily AI limit."
                  : "You're on the free plan. Premium opens the whole Masterclass, paid courses and more AI each day. Nothing renews by itself."}
            </p>
          </div>
          <Link href="/pricing" className={tier === "pro" || plus ? quietButton : primaryButton}>
            {tier === "premium" ? "Upgrade to Premium Pro" : tier || plus ? "See plans" : paymentsEnabled ? "See Premium" : "See pricing"}
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <Card
        title="Payments"
        description={paid.length > 0 ? `${paid.length} ${paid.length === 1 ? "payment" : "payments"}, ${money(spent)} in total. Every payment is a one-time purchase.` : "Every payment is a one-time purchase. We never store your card."}
      >
        {orders.length === 0 ? (
          <p className="rounded-xl bg-white/[.03] px-4 py-8 text-center text-sm text-white/50">No payments yet.</p>
        ) : (
          <ul className="space-y-2">
            {orders.slice(0, shown).map((order) => (
              <li key={order.id}>
                <Row>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {order.title}
                      <Badge tone={STATUS[order.status].tone}>{STATUS[order.status].label}</Badge>
                    </p>
                    <p className="mt-0.5 text-xs text-white/50">
                      {money(order.amount_paise)} · {fullDate(order.paid_at ?? order.created_at)}
                      {order.status === "paid" && order.access_until && ` · access until ${fullDate(order.access_until)}`}
                    </p>
                  </div>
                  {order.status === "created" ? (
                    <button type="button" className={quietButton} disabled={Boolean(checking)} onClick={() => void check(order.id)}>
                      {checking === order.id && <Loader2 size={15} className="animate-spin" />}
                      Check payment
                    </button>
                  ) : (
                    <Link href={`/billing/${order.id}`} className={linkButton}>Receipt</Link>
                  )}
                </Row>
              </li>
            ))}
          </ul>
        )}
        {orders.length > shown && (
          <button type="button" className={`${linkButton} mt-4`} onClick={() => setShown((count) => count + PAGE)}>Show more</button>
        )}
      </Card>

      <p className="px-1 text-xs leading-5 text-white/40">
        Questions about a payment or a refund? <Link href="/support" className="font-semibold text-blue-300 hover:text-blue-200">Contact support</Link>. Prices and refunds are covered in our{" "}
        <Link href="/terms#price" className="font-semibold text-blue-300 hover:text-blue-200">Terms</Link>.
      </p>
    </>
  );
}
