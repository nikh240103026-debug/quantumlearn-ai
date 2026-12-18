"use client";

import { Crown, Lock, Play } from "lucide-react";

import { useOnSale } from "./premium-client";
import { PremiumLink } from "./PremiumLink";

/**
 * Where a premium lecture's video would be, for a learner without access:
 * no video reaches the page, and pressing play opens the premium box.
 */
export function LockedVideo({ code, title, duration }: { code: string; title: string; duration?: string }) {
  const plans = useOnSale("premium", "pro");
  const plan = plans === false ? "the Masterclass pass" : "Premium";
  return (
    <PremiumLink
      href="/pricing"
      request={{ kind: "masterclass", reason: `${code} · ${title} is a premium lecture. Unlock it to watch it, with its quiz, Lab exercise and certificate.` }}
      aria-label={`Unlock ${title}`}
      className="ql-always-dark group relative grid aspect-video min-h-[220px] w-full place-items-center overflow-hidden rounded-2xl bg-[#0b0906] text-center text-white shadow-2xl shadow-[rgb(var(--tier-rgb)/.18)]"
    >
      <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(var(--tier-rgb)/.28),transparent_65%)]" />
      <span
        aria-hidden="true"
        className="absolute inset-0 opacity-[.1] [background-image:radial-gradient(rgb(255_255_255)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
      />
      <span className="relative flex flex-col items-center px-6">
        <span className="relative grid h-20 w-20 place-items-center">
          <span aria-hidden="true" className="ql-halo absolute -inset-6 rounded-full bg-[radial-gradient(closest-side,rgb(var(--tier-rgb)/.55),transparent)]" />
          <span className="relative grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-[var(--tier-light)] to-[var(--tier-deep)] text-[var(--tier-ink)] shadow-[0_18px_50px_-12px_rgb(var(--tier-rgb)/.8)] transition group-hover:scale-105">
            <Play size={30} fill="currentColor" className="ml-1" aria-hidden="true" />
          </span>
          <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full bg-[#0b0906] text-[var(--tier-light)]">
            <Lock size={15} aria-hidden="true" />
          </span>
        </span>
        <span className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-stone-950">
          <Crown size={12} strokeWidth={2.5} aria-hidden="true" /> Premium lecture
        </span>
        <span className="mt-3 text-lg font-semibold sm:text-xl">Unlock this lecture with {plan}</span>
        <span className="mt-1 text-sm text-white/60">
          {code}
          {duration && ` · ${duration}`} · quiz, Lab exercise and certificate included
        </span>
      </span>
    </PremiumLink>
  );
}
