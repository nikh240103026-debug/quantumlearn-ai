import Link from "next/link";
import { ArrowRight, Award, Lock } from "lucide-react";

import { KINDS } from "@/lib/premium-catalog";

type Props = {
  product: { id: string; kind: "premium" | "pro" | "masterclass"; title: string; price: string; days: number | null };
  signedIn: boolean;
  compact?: boolean;
};

/** What opens the Masterclass (a plan or the pass), what it unlocks, and the way to the checkout. */
export function PassOffer({ product, signedIn, compact = false }: Props) {
  const kind = KINDS[product.kind];
  const plan = product.kind === "masterclass" ? "the pass" : product.title;
  return (
    <section className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-white/[.04] to-white/[.04] p-5 sm:p-7">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-amber-200">
        {compact ? <Lock size={14} /> : <Award size={14} />} {product.title}
      </p>
      <p className="mt-3 text-sm leading-6 text-white/85">
        {compact
          ? `This lecture's video, its quiz and graded Lab exercise, and your progress come with ${plan}. Module 01 is free for everyone.`
          : `Module 01 is free. ${product.kind === "masterclass" ? "The pass" : product.title} opens every lecture video, a graded quiz and Lab exercise for every lecture, progress tracking, and a certificate for each level you complete.`}
      </p>
      <p className="mt-4 text-3xl font-semibold">{product.price}</p>
      <p className="text-sm text-white/65">{product.days ? `One payment for ${product.days} days, nothing renews` : "One payment, yours to keep"}</p>
      {/* Signed-out visitors are asked to sign in first, then come back to the checkout. */}
      <Link
        href={`/checkout/${product.id}`}
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
      >
        {signedIn ? kind.cta : `Sign in to ${kind.cta.charAt(0).toLowerCase()}${kind.cta.slice(1)}`} <ArrowRight size={15} />
      </Link>
      <p className="mt-4 text-xs text-white/55">
        UPI, cards, netbanking or wallets, through Razorpay. Have a coupon? Use it at checkout.{" "}
        <Link href="/pricing#refunds" className="underline">Payments and refunds</Link>{" "}
        · College code? <Link href="/organization" className="underline">Join your college</Link>{" "}
        · <Link href="/teachers" className="underline">For teachers and colleges</Link>
      </p>
    </section>
  );
}
