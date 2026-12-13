"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { card, Empty, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { callApi, useApi } from "@/components/ui/useApi";

type Order = {
  id: string;
  title: string;
  amount_paise: number;
  status: "created" | "paid" | "refunded";
  created_at: string;
  paid_at: string | null;
  access_until: string | null;
  payment_id: string | null;
};
type Billing = { enabled: boolean; plus: boolean; orders: Order[] };

const STATUS = { created: "Not paid", paid: "Paid", refunded: "Refunded" };
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const day = (value: string) => new Date(value).toLocaleDateString();

function Orders() {
  const [version, setVersion] = useState(0);
  const { data, problem } = useApi<Billing>(`/api/billing?v=${version}`);
  const returned = useSearchParams().get("order");
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  async function check(orderId: string) {
    setBusy(true);
    setFailure("");
    try {
      const { status } = await callApi<{ status: string }>("/api/billing", "PATCH", { orderId });
      setNotice(status === "paid" ? "Payment received. Thank you!" : status === "pending" ? "The payment hasn't arrived yet. This can take a few minutes." : "");
      setVersion((value) => value + 1);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to check the payment.");
    } finally {
      setBusy(false);
    }
  }

  // Back from Razorpay's page.
  useEffect(() => {
    if (!returned) return;
    const timer = setTimeout(() => void check(returned), 0);
    return () => clearTimeout(timer);
  }, [returned]);

  return (
    <>
      <Problem>{failure || problem}</Problem>
      {notice && <p role="status" className="rounded-xl bg-blue-500/15 p-4 text-sm text-blue-100">{notice}</p>}
      {data && (
        <section className={card}>
          <h2 className="text-lg font-semibold">{data.plus ? "You have Plus" : "You're on the free plan"}</h2>
          <p className="mt-2 text-sm leading-6 text-white/75">
            {data.plus ? "You have a higher daily AI limit." : "Nothing renews by itself."}
          </p>
          <Link href="/pricing" className={`${secondary} mt-4`}>See pricing</Link>
        </section>
      )}
      {data?.orders.length === 0 && <Empty>No payments yet.</Empty>}
      {data?.orders.map((order) => (
        <section key={order.id} className={`${card} flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <h3 className="font-semibold">{order.title}</h3>
            <p className="mt-1 text-sm text-white/70">
              {money(order.amount_paise)} · {STATUS[order.status]} · {day(order.paid_at ?? order.created_at)}
              {order.status === "paid" && order.access_until && ` · until ${day(order.access_until)}`}
            </p>
          </div>
          {order.status === "created" ? (
            <button type="button" className={primary} disabled={busy} onClick={() => void check(order.id)}>Check payment</button>
          ) : (
            <Link href={`/billing/${order.id}`} className={secondary}>Receipt</Link>
          )}
        </section>
      ))}
    </>
  );
}

export default function BillingPage() {
  return (
    <PlainPage title="Payments">
      <Suspense><Orders /></Suspense>
    </PlainPage>
  );
}
