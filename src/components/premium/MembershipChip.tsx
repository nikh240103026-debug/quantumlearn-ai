"use client";

import Link from "next/link";
import { Crown } from "lucide-react";

import { KINDS } from "@/lib/premium-catalog";
import { useMembership } from "./premium-client";

/** A member's plan as a small tag, e.g. beside the dashboard's title. Nothing for everyone else. */
export function MembershipChip() {
  const tier = useMembership()?.tier;
  if (!tier) return null;
  return (
    <Link
      href="/settings#billing"
      className={`ql-fade-in inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[.16em] text-stone-950 shadow-lg ${
        tier === "pro"
          ? "bg-gradient-to-r from-fuchsia-200 via-violet-300 to-amber-300 shadow-fuchsia-900/30"
          : "bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-500 shadow-amber-900/30"
      }`}
    >
      <Crown size={12} strokeWidth={2.6} aria-hidden="true" /> {KINDS[tier].label}
    </Link>
  );
}
