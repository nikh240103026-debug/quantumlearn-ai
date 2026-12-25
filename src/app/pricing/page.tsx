import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, CreditCard, Landmark, ShieldCheck, Smartphone, Wallet } from "lucide-react";

import { price } from "@/lib/billing-format";
import { getOffers } from "@/lib/offers";
import { AI_PER_DAY, benefitsOf, isTier, KINDS } from "@/lib/premium-catalog";
import { site } from "@/lib/site";

export const dynamic = "force-dynamic";

/** The real plans and prices in search results, or "free" while nothing is on sale. */
export async function generateMetadata(): Promise<Metadata> {
  const plans = await getOffers();
  const tiers = plans.filter((plan) => isTier(plan.kind));
  const description = tiers.length
    ? `Learn quantum computing free. ${tiers.map((plan) => `${plan.title} is ${price(plan.amount_paise)} for ${plan.days} days`).join("; ")}: the full Quantum Lab Masterclass, paid courses and more AI tutor help. One payment, nothing renews.`
    : `${site.name} is free: quantum computing lessons, a circuit simulator, Qiskit coding and an AI tutor.`;
  return { title: tiers.length ? "Pricing: Premium and Premium Pro plans" : "Pricing", description, alternates: { canonical: "/pricing" } };
}

const METHODS = [
  [Smartphone, "UPI"],
  [CreditCard, "Debit and credit cards"],
  [Landmark, "Netbanking"],
  [Wallet, "Wallets"],
] as const;

function Bullets({ items, tone, fill }: { items: string[]; tone: string; fill: string }) {
  return (
    <ul className="mt-6 flex-1 space-y-3 text-sm leading-6 text-white/75">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${fill} ${tone}`}>
            <Check size={12} strokeWidth={3} />
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

const FAQ = [
  ["Does anything renew by itself?", "No. Each purchase is one payment, for a set number of days or yours to keep. We don't store your card or set up automatic payments."],
  ["How do I pay?", "In Razorpay's secure window, right on our site: UPI, debit and credit cards, netbanking or wallets. We never see your card number or UPI PIN."],
  ["My college uses QuantumLearn AI", "Open Your college from the Learn menu and enter the join code your college gave you. You don't need to buy a plan while its access lasts."],
  ["I have a coupon code", "Enter it on the checkout page before you pay. Each code works once per person."],
  ["Where are my receipts?", "In your account under Plan & payments. Every payment has a numbered receipt you can print."],
];

export default async function PricingPage() {
  const plans = await getOffers();
  const selling = plans.length > 0;
  const passOnSale = plans.some((plan) => plan.kind === "masterclass" || isTier(plan.kind));
  // With the plans on sale, the free plan's AI has a set daily number.
  const plansOnSale = plans.some((plan) => isTier(plan.kind));

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-28 sm:px-6">
        <header className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-300">Pricing</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.045em] sm:text-6xl">
            {selling ? (
              <>
                Learn for free. <span className="text-white/45">Pay only for the extras.</span>
              </>
            ) : (
              `${site.name} is free to use today.`
            )}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-white/60">
            {selling
              ? "Courses, practice, the Quantum Lab and the AI tutor are free. Add more when you want it, with one payment and nothing that renews."
              : "Courses, practice, the Quantum Lab and the AI tutor are free. Create an account and start learning."}
          </p>
        </header>

        <section aria-label="Plans" className={`mt-14 grid gap-5 ${selling ? "md:grid-cols-2 xl:grid-cols-3" : "max-w-md"}`}>
          <article className="flex flex-col rounded-3xl bg-white/[.03] p-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Free</p>
            <p className="mt-4 flex items-baseline gap-2">
              <span className="text-5xl font-semibold tracking-tight">₹0</span>
              <span className="text-sm text-white/50">always</span>
            </p>
            <Bullets
              tone="text-emerald-300"
              fill="bg-emerald-500/10"
              items={[
                `${selling ? "Free courses" : "Courses"}, practice, assessments and the Quantum Lab`,
                passOnSale ? "Masterclass module 01, with its quizzes and labs" : "Every Quantum Lab Masterclass video",
                plansOnSale ? `The AI tutor, ${AI_PER_DAY.free} messages a day` : "The AI tutor, with a fair-use daily limit",
                "Certificates you earn",
              ]}
            />
            <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/[.08] px-5 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/[.14] mt-8">
              Start learning <ArrowRight size={15} />
            </Link>
          </article>

          {plans.map((plan) => {
            const kind = KINDS[plan.kind];
            const Icon = kind.icon;
            return (
              <article key={plan.id} className={`flex flex-col rounded-3xl p-7 ${kind.card}`}>
                <p className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${kind.fill} ${kind.tone}`}>
                  <Icon size={14} /> {kind.label}
                </p>
                <h2 className="mt-4 text-xl font-semibold tracking-tight">{plan.title}</h2>
                <p className="mt-3 flex items-baseline gap-2">
                  <span className="text-5xl font-semibold tracking-tight">{price(plan.amount_paise)}</span>
                  <span className="text-sm text-white/50">{plan.days ? `for ${plan.days} days` : "once, yours to keep"}</span>
                </p>
                <Bullets items={benefitsOf(plan)} tone={kind.tone} fill={kind.fill} />
                <Link
                  href={`/checkout/${plan.id}`}
                  className={`ql-sheen mt-8 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold shadow-lg transition ${kind.button}`}
                >
                  {kind.cta}<span className="sr-only">: {plan.title}</span> <ArrowRight size={15} />
                </Link>
              </article>
            );
          })}
        </section>

        {selling && (
          <section aria-label="Ways to pay" className="mt-8 flex flex-col gap-4 rounded-3xl bg-white/[.03] p-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-3 text-sm text-white/75">
              <ShieldCheck size={20} className="shrink-0 text-emerald-300" />
              Pay securely with Razorpay. Have a coupon? Enter it at checkout.
            </p>
            <ul className="flex flex-wrap gap-2">
              {METHODS.map(([Icon, label]) => (
                <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-white/[.05] px-3 py-1.5 text-xs text-white/65">
                  <Icon size={13} /> {label}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section id="refunds" className="mt-20 scroll-mt-28">
          <h2 className="text-2xl font-semibold tracking-tight">Payments and refunds</h2>
          {selling ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {FAQ.map(([question, answer]) => (
                <div key={question} className="rounded-2xl bg-white/[.035] p-6">
                  <h3 className="font-semibold">{question}</h3>
                  <p className="mt-2 text-sm leading-6 text-white/65">{answer}</p>
                </div>
              ))}
              <div className="rounded-2xl bg-white/[.035] p-6 md:col-span-2">
                <h3 className="font-semibold">Refunds and problems with a payment</h3>
                <p className="mt-2 text-sm leading-6 text-white/65">
                  Changed your mind? Ask within 7 days of paying for a full refund. For a refund or any problem with a payment,{" "}
                  <Link href="/support" className="font-medium text-blue-300 hover:text-blue-200">contact support</Link> with
                  your receipt number. If you were charged but don&apos;t have access, open Payments in your account and press Check payment.
                  The full rules are in our <Link href="/terms#refunds" className="font-medium text-blue-300 hover:text-blue-200">Terms</Link>.
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-4 max-w-2xl rounded-2xl bg-white/[.035] p-6 text-sm leading-6 text-white/70">
              We don&apos;t take payments or ask for card details, so there is nothing to refund. If we add paid plans, we
              will publish the price and refund terms here first.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
