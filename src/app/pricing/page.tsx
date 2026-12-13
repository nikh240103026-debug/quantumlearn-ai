import type { Metadata } from "next";
import Link from "next/link";

import { card, PlainPage, primary } from "@/components/ui/Plain";
import { paymentsEnabled, rupees } from "@/lib/billing";
import { site } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

import { Plans, type Plan } from "./Plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description: `What ${site.name} costs.`,
};

async function getPlans(): Promise<Plan[]> {
  if (!paymentsEnabled()) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("products")
    .select("id, title, description, amount_paise, days")
    .eq("active", true)
    .order("amount_paise");
  if (error) console.error("[PRICING]", error);
  return (data ?? []).map(({ amount_paise, ...plan }) => ({ ...plan, price: rupees(amount_paise) }));
}

export default async function PricingPage() {
  const plans = await getPlans();

  return (
    <PlainPage title="Pricing" intro={plans.length ? "Start free. Pay only for the extras you want." : "QuantumLearn AI is free to use today."}>
      <section className={card}>
        <p className="text-3xl font-semibold">Free</p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-white/75">
          <li>{plans.length ? "Free courses" : "Courses"}, practice, assessments and the Quantum Lab</li>
          <li>AI tutor, with a fair-use limit</li>
          <li>Certificates you earn</li>
        </ul>
        <Link href="/signup" className={`${primary} mt-6`}>Create an account</Link>
      </section>
      {plans.length > 0 && <Plans plans={plans} />}
      <section id="refunds" className={card}>
        <h2 className="text-lg font-semibold">Payments and refunds</h2>
        <p className="mt-2 text-sm leading-6 text-white/75">
          {plans.length ? (
            <>
              You pay on Razorpay&apos;s page, so we never see your card details. Payments don&apos;t renew by
              themselves. For a refund or any problem with a payment, <Link href="/support" className="text-blue-300 hover:text-blue-200">contact support</Link>.
            </>
          ) : (
            <>
              We don&apos;t take payments or ask for card details, so there is nothing to refund. If we add
              paid plans, we will publish the price and refund terms here first.
            </>
          )}
        </p>
      </section>
    </PlainPage>
  );
}
