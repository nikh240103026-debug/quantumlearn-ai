"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, CreditCard, Landmark, Loader2, Lock, ShieldCheck, Smartphone, Tag, Wallet, X } from "lucide-react";

import { input } from "@/components/ui/Plain";
import { callApi } from "@/components/ui/useApi";
import { accessText, price } from "@/lib/billing-format";

import { loadRazorpay, type CheckoutOptions } from "./razorpay";

type Props = {
  product: { id: string; kind: string; title: string; amount_paise: number; days: number | null };
  /** Where the learner goes once it's theirs. */
  destination: { href: string; label: string };
};

type Quote = { coupon: { code: string; label: string } | null; list: number; discount: number; total: number };
type Started = { orderId: string; done?: boolean; checkout?: CheckoutOptions };
type Stage = "ready" | "starting" | "paying" | "confirming" | "paid" | "pending";

const METHODS = [
  [Smartphone, "UPI"],
  [CreditCard, "Cards"],
  [Landmark, "Netbanking"],
  [Wallet, "Wallets"],
] as const;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const say = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

export function Checkout({ product, destination }: Props) {
  // The Masterclass and the Premium plans pay with a gold button.
  const gold = product.kind === "masterclass" || product.kind === "premium" || product.kind === "pro";
  const [quote, setQuote] = useState<Quote>({ coupon: null, list: product.amount_paise, discount: 0, total: product.amount_paise });
  const [couponOpen, setCouponOpen] = useState(false);
  const [code, setCode] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponProblem, setCouponProblem] = useState("");
  const [adult, setAdult] = useState(false);
  const [stage, setStage] = useState<Stage>("ready");
  const [problem, setProblem] = useState("");
  const [orderId, setOrderId] = useState("");
  // Razorpay's callbacks need the stage as it is now, not as it was when the window opened.
  const stageNow = useRef<Stage>("ready");

  function go(next: Stage) {
    stageNow.current = next;
    setStage(next);
  }

  // Fetch Razorpay's script early, so the window opens at once.
  useEffect(() => {
    if (product.amount_paise > 0) loadRazorpay().catch(() => undefined);
  }, [product.amount_paise]);

  async function applyCoupon(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return;
    setCouponBusy(true);
    setCouponProblem("");
    try {
      setQuote(await callApi<Quote>("/api/billing/quote", "POST", { productId: product.id, code }));
      setCode("");
      setCouponOpen(false);
    } catch (error) {
      setCouponProblem(say(error, "Unable to check that code."));
    } finally {
      setCouponBusy(false);
    }
  }

  function removeCoupon() {
    setQuote({ coupon: null, list: product.amount_paise, discount: 0, total: product.amount_paise });
  }

  // The window's "success" only starts this: access comes when Razorpay confirms it to our server.
  async function confirm(id: string) {
    go("confirming");
    setProblem("");
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const { status } = await callApi<{ status: string }>("/api/billing", "PATCH", { orderId: id });
        if (status === "paid") return go("paid");
      } catch {
        // A slow or failed check: try again.
      }
      await wait(1500);
    }
    go("pending");
  }

  async function pay() {
    go("starting");
    setProblem("");
    try {
      const Razorpay = quote.total > 0 ? await loadRazorpay() : null;
      const started = await callApi<Started>("/api/billing", "POST", { productId: product.id, code: quote.coupon?.code, adult });
      setOrderId(started.orderId);
      if (started.done) return go("paid");
      if (!started.checkout || !Razorpay) throw new Error("Unable to start the payment. Please try again.");

      const payment = new Razorpay({
        ...started.checkout,
        theme: { color: gold ? "#f59e0b" : "#2563eb" },
        handler: () => void confirm(started.orderId),
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (stageNow.current !== "paying") return;
            go("ready");
            setProblem("The payment window was closed before the payment finished.");
          },
        },
        retry: { enabled: true },
      });
      payment.on("payment.failed", (response) => {
        const reason = response.error?.description;
        setProblem(`That payment didn't go through${reason ? `: ${reason}` : ""}. You can try again or choose another way to pay.`);
      });
      go("paying");
      payment.open();
    } catch (error) {
      go("ready");
      setProblem(say(error, "Unable to start the payment."));
    }
  }

  if (stage === "paid") {
    return (
      <section role="status" className="rounded-3xl bg-emerald-500/10 p-7 text-center sm:p-9">
        <span className="ql-pop mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/20 text-emerald-300">
          <Check size={30} strokeWidth={3} />
        </span>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight">{quote.total ? "Payment received" : "It's yours"}</h2>
        <p className="mt-2 text-sm leading-6 text-white/65">
          {product.title} is ready to use. Your receipt is in Payments in your account.
        </p>
        <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href={destination.href} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500">
            {destination.label} <ArrowRight size={15} />
          </Link>
          {orderId && (
            <Link href={`/billing/${orderId}`} className="inline-flex items-center justify-center rounded-xl bg-white/[.07] px-5 py-3 text-sm text-white/80 transition hover:bg-white/[.13]">
              See receipt
            </Link>
          )}
        </div>
      </section>
    );
  }

  if (stage === "pending") {
    return (
      <section role="status" className="rounded-3xl bg-amber-500/10 p-7 sm:p-8">
        <Clock size={22} className="text-amber-300" />
        <h2 className="mt-4 text-xl font-semibold tracking-tight">Waiting for Razorpay</h2>
        <p className="mt-2 text-sm leading-6 text-white/70">
          The payment hasn&apos;t arrived yet. This can take a few minutes. If money left your account, your access
          starts as soon as Razorpay confirms it and we&apos;ll send you a notification. You won&apos;t be charged twice.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => void confirm(orderId)} className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500">
            Check again
          </button>
          <Link href={`/billing?order=${orderId}`} className="inline-flex items-center justify-center rounded-xl bg-white/[.07] px-5 py-3 text-sm text-white/80 transition hover:bg-white/[.13]">
            Go to Payments
          </Link>
        </div>
      </section>
    );
  }

  const busy = stage !== "ready";
  const payLabel =
    stage === "starting"
      ? quote.total ? "Opening Razorpay…" : "Getting it ready…"
      : stage === "paying"
        ? "Finish in the Razorpay window"
        : stage === "confirming"
          ? "Confirming your payment…"
          : quote.total ? `Pay ${price(quote.total)}` : "Get it free";

  return (
    <section aria-label="Order summary" className="rounded-3xl bg-white/[.045] p-6 sm:p-7">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Order summary</h2>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex items-start justify-between gap-4">
          <dt className="text-white/80">{product.title}</dt>
          <dd className="tabular-nums text-white/80">{price(quote.list)}</dd>
        </div>
        {quote.coupon && (
          <div className="flex items-center justify-between gap-4 text-emerald-300">
            <dt className="flex min-w-0 items-center gap-2">
              <Tag size={14} className="shrink-0" />
              <span className="truncate font-semibold">{quote.coupon.code}</span>
              <span className="shrink-0 text-emerald-300/75">{quote.coupon.label}</span>
              <button type="button" onClick={removeCoupon} disabled={busy} aria-label="Remove coupon" className="shrink-0 rounded-full p-1 text-white/50 transition hover:bg-white/10 hover:text-white">
                <X size={13} />
              </button>
            </dt>
            <dd className="tabular-nums">−{price(quote.discount)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-5 flex items-end justify-between gap-4 rounded-2xl bg-white/[.05] px-4 py-4">
        <span className="pb-1 text-sm text-white/65">Total</span>
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{price(quote.total)}</span>
      </div>
      <p className="mt-2 px-1 text-xs text-white/45">{accessText(product.days)} · one payment, nothing renews</p>

      {!quote.coupon &&
        (couponOpen ? (
          <form onSubmit={(event) => void applyCoupon(event)} className="mt-5 flex gap-2">
            <input
              aria-label="Coupon code"
              placeholder="Coupon code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={30}
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className={`${input} uppercase placeholder:normal-case`}
            />
            <button type="submit" disabled={couponBusy || !code.trim()} className="inline-flex min-w-20 items-center justify-center rounded-xl bg-white/[.08] px-4 text-sm font-semibold text-white/85 transition hover:bg-white/[.14] disabled:opacity-50">
              {couponBusy ? <Loader2 size={16} className="animate-spin" /> : "Apply"}
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setCouponOpen(true)} disabled={busy} className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-blue-300 transition hover:text-blue-200">
            <Tag size={14} /> Have a coupon code?
          </button>
        ))}
      {couponProblem && <p role="alert" className="mt-2 text-sm text-red-300">{couponProblem}</p>}

      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl bg-white/[.03] p-4 text-sm leading-6 text-white/75">
        <input type="checkbox" className="mt-1.5 h-4 w-4 shrink-0 accent-blue-500" checked={adult} disabled={busy} onChange={(event) => setAdult(event.target.checked)} />
        I am 18 or older, or an adult is making this payment for me.
      </label>

      <button
        type="button"
        onClick={() => void pay()}
        disabled={!adult || busy}
        className={`mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:opacity-50 ${gold ? "bg-amber-400 text-slate-950 hover:bg-amber-300" : "bg-blue-600 text-white hover:bg-blue-500"}`}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Lock size={15} />}
        {payLabel}
      </button>
      {problem && <p role="alert" className="mt-3 rounded-xl bg-red-400/10 p-3 text-sm leading-6 text-red-200">{problem}</p>}

      <div className="mt-6 space-y-3">
        <p className="flex items-center gap-2 text-xs font-medium text-white/65">
          <ShieldCheck size={15} className="text-emerald-300" /> Secure payment by Razorpay
        </p>
        <ul className="flex flex-wrap gap-1.5" aria-label="Ways to pay">
          {METHODS.map(([Icon, label]) => (
            <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-white/[.05] px-2.5 py-1 text-[11px] text-white/60">
              <Icon size={12} /> {label}
            </li>
          ))}
        </ul>
        <p className="text-xs leading-5 text-white/45">
          We never see your card number or UPI PIN.{" "}
          <Link href="/pricing#refunds" className="font-medium text-blue-300 hover:text-blue-200">Payments and refunds</Link>
        </p>
      </div>
    </section>
  );
}
