"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, Lock } from "lucide-react";

import { callApi } from "@/components/ui/useApi";

type Props = {
  product: { id: string; title: string; price: string; days: number | null };
  signedIn: boolean;
  compact?: boolean;
};

/** The Masterclass pass: what it unlocks and the Razorpay button. */
export function PassOffer({ product, signedIn, compact = false }: Props) {
  const router = useRouter();
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function buy() {
    setBusy(true);
    setProblem("");
    try {
      const { url } = await callApi<{ url: string }>("/api/billing", "POST", { productId: product.id, adult });
      if (url.startsWith("/")) router.push(url);
      else window.location.assign(url);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to start the payment.");
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-white/[.04] to-white/[.04] p-5 sm:p-7">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-amber-200">
        {compact ? <Lock size={14} /> : <Award size={14} />} {product.title}
      </p>
      <p className="mt-3 text-sm leading-6 text-white/85">
        {compact
          ? "The video is free. The quiz, the graded lab exercise and your progress for this lecture come with the pass."
          : "Every video is free to watch. The pass adds a graded quiz and lab exercise for every lecture, progress tracking, and a certificate for each level you complete."}
      </p>
      <p className="mt-4 text-3xl font-semibold">{product.price}</p>
      <p className="text-sm text-white/65">{product.days ? `One payment for ${product.days} days` : "One payment, no end date"}</p>
      {signedIn ? (
        <>
          <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-white/75">
            <input type="checkbox" className="mt-1.5" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
            I am 18 or older, or an adult is making this payment for me.
          </label>
          <button type="button" disabled={busy || !adult} onClick={() => void buy()} className="mt-4 rounded-full bg-amber-400 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50">
            {busy ? "Opening Razorpay…" : "Get the pass"}
          </button>
          {problem && <p role="alert" className="mt-3 text-sm text-red-300">{problem}</p>}
        </>
      ) : (
        <Link href="/login" className="mt-4 inline-flex rounded-full bg-amber-400 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300">
          Sign in to get the pass
        </Link>
      )}
      <p className="mt-4 text-xs text-white/55">
        Paid on Razorpay&apos;s page. <Link href="/pricing#refunds" className="underline">Payments and refunds</Link>
      </p>
    </section>
  );
}
