"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, BookOpen, Bot, Check, CreditCard, Crown, Landmark, PlaySquare, Receipt, ShieldCheck, Smartphone, Wallet } from "lucide-react";

import { useMembership, useOffers } from "@/components/premium/premium-client";
import { accessText, price } from "@/lib/billing-format";
import { AI_PER_DAY, benefitsOf, KINDS, type Offer, type Tier } from "@/lib/premium-catalog";

const METHODS = [
  [Smartphone, "UPI"],
  [CreditCard, "Cards"],
  [Landmark, "Netbanking"],
  [Wallet, "Wallets"],
] as const;

/**
 * The home page's premium offers. Shown only while something is on sale,
 * so nobody is shown a price they can't pay. Members see their plan instead.
 */
export function PremiumSection() {
  const offers = useOffers();
  const membership = useMembership();
  if (membership?.tier) return <MemberPanel tier={membership.tier} until={membership.until} offers={offers ?? []} />;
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

/** Whole days left until a date; 0 once it has passed. */
function daysUntil(value: string | null): number | null {
  if (!value) return null;
  return Math.max(0, Math.ceil((Date.parse(value) - Date.now()) / 86_400_000));
}

const longDay = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

/** A member's home: their plan, what it opens, and (for Premium) the way up. */
function MemberPanel({ tier, until, offers }: { tier: Tier; until: string | null; offers: Offer[] }) {
  const kind = KINDS[tier];
  const Icon = kind.icon;
  const left = daysUntil(until);
  const upgrade = tier === "premium" ? offers.find((offer) => offer.kind === "pro") : undefined;
  const renew = offers.find((offer) => offer.kind === tier);
  const pro = tier === "pro";
  const tiles = [
    { href: "/masterclass", icon: PlaySquare, title: "Masterclass", text: "Every lecture, quiz, Lab exercise and certificate", cta: "Continue" },
    { href: "/ai-tutor", icon: Bot, title: "AI tutor", text: `${AI_PER_DAY[tier]} messages a day`, cta: "Ask a question" },
    { href: "/courses", icon: BookOpen, title: "Courses", text: "Every paid course is open to you", cta: "Browse" },
  ];

  return (
    <section id="premium" aria-labelledby="premium-title" className="ql-always-dark relative overflow-hidden bg-[#07060a] py-20 text-white sm:py-24" style={{ "--premium-glow": kind.glow } as CSSProperties}>
      <div aria-hidden="true" className="pointer-events-none absolute -top-56 left-1/2 h-[560px] w-[1200px] -translate-x-1/2 bg-[radial-gradient(closest-side,var(--premium-glow),transparent)]" />
      {pro && <div aria-hidden="true" className="pointer-events-none absolute -bottom-56 left-[-160px] h-[520px] w-[720px] bg-[radial-gradient(closest-side,rgba(245,180,60,.16),transparent)]" />}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[.06] [background-image:radial-gradient(rgb(255_255_255)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5">
            <span className="relative grid h-16 w-16 shrink-0 place-items-center">
              <span aria-hidden="true" className="ql-halo absolute -inset-4 rounded-full bg-[radial-gradient(closest-side,var(--premium-glow),transparent)]" />
              <span className={`relative grid h-16 w-16 place-items-center rounded-[20px] shadow-[0_18px_40px_-12px_var(--premium-glow)] ${kind.medal}`}>
                <Icon size={28} strokeWidth={2.2} aria-hidden="true" />
              </span>
            </span>
            <div>
              <p className={`text-[11px] font-bold uppercase tracking-[.28em] ${kind.tone}`}>Your membership</p>
              <h2 id="premium-title" className="mt-1.5 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                You&apos;re on{" "}
                <span className={`bg-clip-text text-transparent ${pro ? "bg-gradient-to-r from-fuchsia-200 via-violet-300 to-amber-200" : "bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-500"}`}>
                  {kind.label}
                </span>
              </h2>
              <p className="mt-1.5 text-sm text-white/60">
                {until ? `Active until ${longDay(until)}${left !== null ? ` · ${left} ${left === 1 ? "day" : "days"} left` : ""}` : "Active"} · nothing renews by itself
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {renew && left !== null && left <= 5 && (
              <Link href={`/checkout/${renew.id}`} className={`ql-sheen inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg ${kind.button}`}>
                Add 30 days · {price(renew.amount_paise)}
              </Link>
            )}
            <Link href="/settings#billing" className="inline-flex items-center gap-2 rounded-xl bg-white/[.07] px-4 py-2.5 text-sm font-semibold text-white/85 transition hover:bg-white/[.12]">
              <Receipt size={15} aria-hidden="true" /> Plan &amp; receipts
            </Link>
          </div>
        </div>

        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {tiles.map(({ href, icon: TileIcon, title, text, cta }) => (
            <li key={href}>
              <Link href={href} className={`group flex h-full flex-col rounded-[22px] p-6 transition hover:-translate-y-0.5 ${kind.card} hover:brightness-110`}>
                <span className={`grid h-11 w-11 place-items-center rounded-2xl ${kind.fill} ${kind.tone}`}>
                  <TileIcon size={21} aria-hidden="true" />
                </span>
                <span className="mt-5 text-lg font-semibold">{title}</span>
                <span className="mt-1 flex-1 text-sm leading-6 text-white/65">{text}</span>
                <span className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold ${kind.tone}`}>
                  {cta} <ArrowRight size={15} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {upgrade && (
          <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-[22px] bg-gradient-to-r from-fuchsia-500/15 via-violet-500/10 to-amber-500/10 p-6 sm:flex-row sm:items-center">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-fuchsia-100">
                <Crown size={16} aria-hidden="true" /> Need more AI?
              </p>
              <p className="mt-1 text-sm text-white/65">
                Premium Pro gives you {AI_PER_DAY.pro} AI messages a day instead of {AI_PER_DAY.premium}, with everything you have now.
              </p>
            </div>
            <Link href={`/checkout/${upgrade.id}`} className={`ql-sheen inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold shadow-lg ${KINDS.pro.button}`}>
              {KINDS.pro.cta} · {price(upgrade.amount_paise)} <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
