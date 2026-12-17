"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, Check, CreditCard, Crown, Landmark, ShieldCheck, Smartphone, Wallet } from "lucide-react";

import { useOffers } from "@/components/premium/premium-client";
import { accessText, price } from "@/lib/billing-format";
import { benefitsOf, KINDS } from "@/lib/premium-catalog";

const METHODS = [
  [Smartphone, "UPI"],
  [CreditCard, "Cards"],
  [Landmark, "Netbanking"],
  [Wallet, "Wallets"],
] as const;

/**
 * The home page's premium offers. Shown only while something is on sale,
 * so nobody is shown a price they can't pay.
 */
export function PremiumSection() {
  const offers = useOffers();
  if (!offers?.length) return null;

  return (
    <section id="premium" aria-labelledby="premium-title" className="ql-always-dark relative overflow-hidden bg-[#07060a] py-24 text-white sm:py-28">
      <div aria-hidden="true" className="pointer-events-none absolute -top-48 left-1/2 h-[520px] w-[1100px] -translate-x-1/2 bg-[radial-gradient(closest-side,rgba(245,180,60,.22),transparent)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-56 right-[-200px] h-[520px] w-[720px] bg-[radial-gradient(closest-side,rgba(140,100,255,.16),transparent)]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[.06] [background-image:radial-gradient(rgb(255_255_255)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <header className="mx-auto max-w-2xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[.22em] text-stone-950 shadow-lg shadow-amber-900/30">
            <Crown size={13} strokeWidth={2.5} aria-hidden="true" /> Premium
          </p>
          <h2 id="premium-title" className="mt-5 text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
            Go further with{" "}
            <span className="bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-500 bg-clip-text text-transparent">Premium</span>
          </h2>
          <p className="mt-4 text-base leading-7 text-white/65 sm:text-lg">
            Lessons, practice and the Quantum Lab stay free. Premium opens the full Masterclass, more AI help and paid courses: one
            payment each, nothing renews.
          </p>
        </header>

        <ul className={`mx-auto mt-14 grid gap-5 ${offers.length === 1 ? "max-w-md" : offers.length === 2 ? "max-w-4xl md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3"}`}>
          {offers.map((offer) => {
            const kind = KINDS[offer.kind];
            const Icon = kind.icon;
            return (
              <li
                key={offer.id}
                className={`relative flex flex-col overflow-hidden rounded-[26px] p-7 shadow-[0_30px_80px_-40px_var(--premium-glow)] ${kind.card}`}
                style={{ "--premium-glow": kind.glow } as CSSProperties}
              >
                <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,var(--premium-glow),transparent)]" />
                <div className="relative flex items-center gap-3">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl shadow-lg ${kind.medal}`}>
                    <Icon size={21} strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <span className={`text-xs font-bold uppercase tracking-[.18em] ${kind.tone}`}>{kind.label}</span>
                </div>
                <h3 className="relative mt-5 text-xl font-semibold tracking-tight">{offer.title}</h3>
                <p className="relative mt-3 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-5xl font-semibold tracking-tight">{price(offer.amount_paise)}</span>
                  <span className="text-sm text-white/55">{accessText(offer.days)}</span>
                </p>
                <ul className="relative mt-6 flex-1 space-y-3 text-sm leading-6 text-white/80">
                  {benefitsOf(offer).map((benefit) => (
                    <li key={benefit} className="flex gap-3">
                      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${kind.fill} ${kind.tone}`}>
                        <Check size={12} strokeWidth={3} aria-hidden="true" />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/checkout/${offer.id}`}
                  className={`ql-sheen relative mt-8 flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold shadow-lg transition ${kind.button}`}
                >
                  {kind.cta}
                  <span className="sr-only">: {offer.title}</span> · {price(offer.amount_paise)} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mx-auto mt-8 flex max-w-4xl flex-col items-center justify-between gap-4 rounded-2xl bg-white/[.04] px-5 py-4 sm:flex-row">
          <p className="flex items-center gap-2.5 text-sm text-white/70">
            <ShieldCheck size={18} className="shrink-0 text-emerald-300" aria-hidden="true" /> Secure payment by Razorpay. Have a coupon? Enter it at checkout.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {METHODS.map(([MethodIcon, label]) => (
              <span key={label} className="inline-flex items-center gap-1.5 rounded-full bg-white/[.06] px-2.5 py-1 text-[11px] text-white/60">
                <MethodIcon size={12} aria-hidden="true" /> {label}
              </span>
            ))}
            <Link href="/pricing" className="ml-1 inline-flex items-center gap-1 text-sm font-semibold text-amber-200 transition hover:text-amber-100">
              Compare plans <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
