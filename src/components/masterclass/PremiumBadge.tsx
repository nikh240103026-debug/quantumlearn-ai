"use client";

import { Crown } from "lucide-react";

import { useOnSale } from "@/components/premium/premium-client";

const TONES = {
  /** The Masterclass as a whole. */
  gold: "bg-gradient-to-r from-amber-300 to-yellow-500 text-stone-950 shadow-amber-900/40",
  /** One batch: bronze, gold or platinum, from the --tier variables. */
  tier: "bg-gradient-to-r from-[var(--tier-light)] to-[var(--tier)] text-[var(--tier-ink)] shadow-black/40",
};

/**
 * The tag of the Quantum Lab Masterclass. It says "Premium" once the pass is
 * on sale, and "Free" until then (premium read as paid while nothing was).
 * Pages that know pass `premium`; otherwise it asks what is on sale.
 */
export function PremiumBadge({
  size = "sm",
  tone = "gold",
  premium,
  className = "",
}: {
  size?: "xs" | "sm";
  tone?: keyof typeof TONES;
  premium?: boolean;
  className?: string;
}) {
  // A plan or the older pass on sale: the Masterclass is premium now.
  const onSale = useOnSale("premium", "pro", "masterclass");
  const paid = premium ?? onSale === true;
  const small = size === "xs";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-bold uppercase tracking-wider shadow-sm ${TONES[tone]} ${
        small ? "px-1.5 py-px text-[9px]" : "px-2.5 py-0.5 text-[10px]"
      } ${className}`}
    >
      <Crown size={small ? 9 : 11} strokeWidth={2.5} aria-hidden="true" /> {paid ? "Premium" : small ? "Free" : "Free while in release"}
    </span>
  );
}
