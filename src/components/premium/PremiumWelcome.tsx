"use client";

import Link from "next/link";
import { ArrowDown, Crown } from "lucide-react";

import { AI_PER_DAY, KINDS } from "@/lib/premium-catalog";
import { useMembership } from "./premium-client";

/** The first thing a member sees on the home page: their plan, in its colours. Nothing for everyone else. */
export function PremiumWelcome() {
  const tier = useMembership()?.tier;
  if (!tier) return null;
  const pro = tier === "pro";
  return (
    <div
      className={`ql-always-dark ql-fade-in relative overflow-hidden text-white ${
        pro ? "bg-gradient-to-r from-[#1a0f24] via-[#140c1c] to-[#1d1408]" : "bg-gradient-to-r from-[#1d1408] via-[#120e08] to-[#1d1408]"
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          pro
            ? "bg-[radial-gradient(600px_80px_at_20%_0%,rgba(217,120,255,.25),transparent),radial-gradient(600px_80px_at_80%_100%,rgba(245,180,60,.2),transparent)]"
            : "bg-[radial-gradient(700px_90px_at_50%_0%,rgba(245,180,60,.25),transparent)]"
        }`}
      />
      <div className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-3 text-center text-sm sm:px-6">
        <span className="inline-flex items-center gap-2 font-semibold">
          <Crown size={15} className={pro ? "text-fuchsia-200" : "text-amber-300"} aria-hidden="true" />
          Welcome back to{" "}
          <span className={`bg-clip-text text-transparent ${pro ? "bg-gradient-to-r from-fuchsia-200 via-violet-300 to-amber-200" : "bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-400"}`}>
            QuantumLearn {KINDS[tier].label}
          </span>
        </span>
        <span className="hidden text-white/55 sm:inline">The whole Masterclass, every paid course and {AI_PER_DAY[tier]} AI messages a day are yours.</span>
        <Link href="#premium" className={`inline-flex items-center gap-1 font-semibold transition hover:text-white ${pro ? "text-fuchsia-200" : "text-amber-200"}`}>
          Your membership <ArrowDown size={14} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
