"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowRight, Check, ShieldCheck, X } from "lucide-react";

import { accessText, price } from "@/lib/billing-format";
import { AI_PER_DAY, benefitsOf, isTier, KINDS, type Offer, type OfferKind, type PremiumRequest } from "@/lib/premium-catalog";

const REASONS: Record<OfferKind, string> = {
  premium: `Premium opens the whole Masterclass, every paid course and ${AI_PER_DAY.premium} AI messages a day.`,
  pro: `Premium Pro gives you ${AI_PER_DAY.pro} AI messages a day, with everything in Premium.`,
  masterclass: "This lecture is part of Premium. Module 01 stays free for everyone.",
  plus: "Plus raises your daily limit for the AI tutor.",
  course: "The lessons of this course open as soon as you buy it.",
};

/** One line under each plan in the picker. */
const PICK_LINE: Record<OfferKind, string> = {
  premium: `Masterclass, courses, ${AI_PER_DAY.premium} AI a day`,
  pro: `Everything, ${AI_PER_DAY.pro} AI a day`,
  masterclass: "The whole Masterclass",
  plus: "More AI each day",
  course: "This course only",
};

const FOCUSABLE = "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * The premium box: what unlocks a locked thing, its price, and the way to buy
 * it. With both plans on sale, it lets the learner choose between them.
 */
export function PremiumDialog({ offers, request, onClose }: { offers: Offer[]; request: PremiumRequest; onClose: () => void }) {
  const [chosenId, setChosenId] = useState(offers[0].id);
  const offer = offers.find((item) => item.id === chosenId) ?? offers[0];
  const kind = KINDS[offer.kind];
  const Icon = kind.icon;
  const titleId = useId();
  const textId = useId();
  const buy = useRef<HTMLAnchorElement>(null);
  const plans = offers.length > 1 && offers.every((item) => isTier(item.kind) || item.kind === "course");
  const headline = plans && offers.some((item) => item.kind === "premium") ? KINDS.premium.headline : kind.headline;

  useEffect(() => {
    buy.current?.focus();
    // The page stays put behind the box.
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      root.style.overflow = before;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  // Tab goes round inside the box.
  const trap = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="ql-always-dark fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-6">
      <div className="ql-fade-in absolute inset-0 bg-[#020308]/75 backdrop-blur-md" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        onKeyDown={trap}
        className="ql-premium-in relative max-h-[calc(100dvh-24px)] w-full max-w-[480px] overflow-y-auto overflow-x-hidden rounded-[28px] bg-[#0b0a0f] text-white shadow-[0_50px_140px_-30px_rgba(0,0,0,.9)]"
        style={{ "--premium-glow": kind.glow } as CSSProperties}
      >
        <div aria-hidden="true" className="pointer-events-none absolute -top-44 left-1/2 h-80 w-[150%] -translate-x-1/2 bg-[radial-gradient(closest-side,var(--premium-glow),transparent)] transition-[background] duration-500" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[.08] [background-image:radial-gradient(rgb(255_255_255)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_bottom,black,transparent_55%)]"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-[1] grid h-9 w-9 place-items-center rounded-full bg-white/[.06] text-white/70 transition hover:bg-white/[.12] hover:text-white"
        >
          <X size={18} />
        </button>

        <div className="relative px-7 pt-10 text-center">
          <div className="relative mx-auto h-[72px] w-[72px]">
            <span aria-hidden="true" className="ql-halo absolute -inset-5 rounded-full bg-[radial-gradient(closest-side,var(--premium-glow),transparent)]" />
            <span className={`relative grid h-full w-full place-items-center rounded-[22px] shadow-[0_18px_40px_-12px_var(--premium-glow)] ${kind.medal}`}>
              <Icon size={32} strokeWidth={2.2} aria-hidden="true" />
            </span>
          </div>
          <p className={`mt-6 text-[11px] font-bold uppercase tracking-[.3em] ${kind.tone}`}>Premium</p>
          <h2 id={titleId} className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.02em]">
            {headline}
          </h2>
          <p id={textId} className="mx-auto mt-2 max-w-[38ch] text-sm leading-6 text-white/65">
            {request.reason ?? REASONS[request.kind]}
          </p>
        </div>

        {plans && (
          <div role="radiogroup" aria-label="Choose a plan" className="relative mx-5 mt-6 grid grid-cols-2 gap-2.5">
            {offers.map((item) => {
              const info = KINDS[item.kind];
              const ItemIcon = info.icon;
              const chosen = item.id === offer.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  onClick={() => setChosenId(item.id)}
                  className={`relative rounded-2xl p-3.5 text-left transition ${
                    chosen ? "bg-white/[.11] shadow-[0_14px_40px_-18px_var(--premium-glow)]" : "bg-white/[.035] hover:bg-white/[.07]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${info.medal}`}>
                      <ItemIcon size={14} strokeWidth={2.4} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 truncate text-sm font-semibold">{item.kind === "course" ? item.title : info.label}</span>
                    {chosen && <Check size={15} strokeWidth={3} className={`ml-auto shrink-0 ${info.tone}`} aria-hidden="true" />}
                  </span>
                  <span className="mt-2 block text-xl font-semibold tracking-tight">
                    {price(item.amount_paise)}
                    <span className="ml-1 text-xs font-normal text-white/50">{item.days ? `/ ${item.days} days` : "once"}</span>
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-4 text-white/55">{PICK_LINE[item.kind]}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className={`relative mx-5 rounded-2xl bg-white/[.045] p-5 ${plans ? "mt-2.5" : "mt-6"}`}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 text-left">
              <p className="font-semibold">{offer.title}</p>
              <p className="mt-0.5 text-xs text-white/55">{accessText(offer.days)} · one payment, nothing renews</p>
            </div>
            <p className="shrink-0 text-3xl font-semibold tracking-tight">{price(offer.amount_paise)}</p>
          </div>
          <ul className="mt-4 space-y-2.5 text-left text-sm leading-5 text-white/80">
            {benefitsOf(offer).map((benefit) => (
              <li key={benefit} className="flex gap-2.5">
                <span className={`mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full ${kind.fill} ${kind.tone}`}>
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                </span>
                {benefit}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative px-5 pb-6 pt-5">
          <Link
            ref={buy}
            href={`/checkout/${offer.id}`}
            onClick={onClose}
            className={`ql-sheen flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-[15px] font-semibold shadow-lg transition ${kind.button}`}
          >
            {kind.cta} · {price(offer.amount_paise)} <ArrowRight size={17} aria-hidden="true" />
          </Link>
          <div className="mt-3 flex items-center justify-between gap-3 px-1 text-sm">
            <Link href="/pricing" onClick={onClose} className="text-white/65 transition hover:text-white">
              See all plans
            </Link>
            <button type="button" onClick={onClose} className="text-white/55 transition hover:text-white">
              Not now
            </button>
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-white/45">
            <ShieldCheck size={13} className="shrink-0 text-emerald-300/80" aria-hidden="true" /> Secure payment by Razorpay · UPI, cards, netbanking, wallets
          </p>
        </div>
      </div>
    </div>
  );
}
