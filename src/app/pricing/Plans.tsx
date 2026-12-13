"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { card, primary, Problem } from "@/components/ui/Plain";
import { callApi } from "@/components/ui/useApi";

export type Plan = { id: string; title: string; description: string; price: string; days: number | null };

export function Plans({ plans }: { plans: Plan[] }) {
  const router = useRouter();
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function buy(productId: string) {
    setBusy(true);
    setProblem("");
    try {
      const { url } = await callApi<{ url: string }>("/api/billing", "POST", { productId, adult });
      if (url.startsWith("/")) router.push(url);
      else window.location.assign(url);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Unable to start the payment.");
      setBusy(false);
    }
  }

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        {plans.map((plan) => (
          <section key={plan.id} className={`${card} flex flex-col`}>
            <h2 className="text-lg font-semibold">{plan.title}</h2>
            <p className="mt-3 text-3xl font-semibold">{plan.price}</p>
            <p className="mt-1 text-sm text-white/65">{plan.days ? `One payment for ${plan.days} days` : "One payment, no end date"}</p>
            {plan.description && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-white/75">{plan.description}</p>}
            <button type="button" className={`${primary} mt-6`} disabled={busy || !adult} onClick={() => void buy(plan.id)}>
              Buy<span className="sr-only"> {plan.title}</span>
            </button>
          </section>
        ))}
      </div>
      <label className="flex items-start gap-3 text-sm leading-6 text-white/75">
        <input type="checkbox" className="mt-1.5" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
        I am 18 or older, or an adult is making this payment for me.
      </label>
      <Problem>{problem}</Problem>
    </>
  );
}
