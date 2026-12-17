"use client";

import { useSyncExternalStore } from "react";

import { offerFor, type Offer, type OfferKind, type PremiumRequest } from "@/lib/premium-catalog";

/*
 * The premium box, from anywhere: openPremium() asks PremiumHost (mounted
 * once in the root layout) to show what unlocks a locked thing. Offers are
 * fetched once per page load and shared.
 */

export const PREMIUM_EVENT = "ql:premium";

let offers: Offer[] | null = null;
let loading: Promise<Offer[]> | null = null;
const listeners = new Set<() => void>();

export function loadOffers(): Promise<Offer[]> {
  loading ??= fetch("/api/billing/offers")
    .then((response) => (response.ok ? response.json() : { offers: [] }))
    .then((data: { offers?: unknown }) => (Array.isArray(data.offers) ? (data.offers as Offer[]) : []))
    .catch(() => {
      // Try again next time; show nothing for now.
      loading = null;
      return [];
    })
    .then((list) => {
      offers = list;
      listeners.forEach((listener) => listener());
      return list;
    });
  return loading;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void loadOffers();
  return () => listeners.delete(listener);
}

/** What is on sale; null until loaded. */
export function useOffers(): Offer[] | null {
  return useSyncExternalStore(subscribe, () => offers, () => null);
}

/** Whether this kind of product is on sale; null until known. */
export function useOnSale(kind: OfferKind): boolean | null {
  const list = useOffers();
  return list === null ? null : list.some((offer) => offer.kind === kind);
}

/**
 * Opens the premium box for what was asked. Resolves false when nothing on
 * sale unlocks it, so the caller can do something else instead.
 */
export async function openPremium(request: PremiumRequest): Promise<boolean> {
  if (!offerFor(await loadOffers(), request)) return false;
  window.dispatchEvent(new CustomEvent<PremiumRequest>(PREMIUM_EVENT, { detail: request }));
  return true;
}

const KINDS: readonly string[] = ["plus", "masterclass", "course"];

/** Opens the premium box if an API answer says premium would unlock it. */
export function notePremium(data: unknown) {
  const premium = (data as { premium?: Partial<PremiumRequest> } | null)?.premium;
  if (!premium || typeof premium.kind !== "string" || !KINDS.includes(premium.kind)) return;
  void openPremium({
    kind: premium.kind as OfferKind,
    courseId: typeof premium.courseId === "string" ? premium.courseId : undefined,
    reason: typeof premium.reason === "string" ? premium.reason : undefined,
  });
}
