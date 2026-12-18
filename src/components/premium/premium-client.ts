"use client";

import { useSyncExternalStore } from "react";

import { offerFor, type Offer, type OfferKind, type PremiumRequest, type Tier } from "@/lib/premium-catalog";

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

/** Whether any of these kinds of product is on sale; null until known. */
export function useOnSale(...kinds: OfferKind[]): boolean | null {
  const list = useOffers();
  return list === null ? null : list.some((offer) => kinds.includes(offer.kind));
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

const KINDS: readonly string[] = ["premium", "pro", "plus", "masterclass", "course"];

/* ------------------------------------------------------- my membership -- */

export type MembershipState = { tier: Tier | null; until: string | null };

const NO_PLAN: MembershipState = { tier: null, until: null };
let membership: MembershipState | null = null;
let membershipLoad: Promise<MembershipState> | null = null;
const memberListeners = new Set<() => void>();

function loadMembership(): Promise<MembershipState> {
  membershipLoad ??= fetch("/api/billing/membership", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : NO_PLAN))
    .catch(() => {
      membershipLoad = null;
      return NO_PLAN;
    })
    .then((data: Partial<MembershipState>) => {
      const tier = data.tier === "premium" || data.tier === "pro" ? data.tier : null;
      membership = { tier, until: tier && typeof data.until === "string" ? data.until : null };
      memberListeners.forEach((listener) => listener());
      return membership;
    });
  return membershipLoad;
}

function subscribeMembership(listener: () => void) {
  memberListeners.add(listener);
  void loadMembership();
  return () => memberListeners.delete(listener);
}

const noSubscription = () => () => {};

/**
 * The signed-in learner's plan (Premium, Premium Pro or none); null while
 * unknown or signed out. Asked once per page load.
 */
export function useMembership(signedIn = true): MembershipState | null {
  return useSyncExternalStore(signedIn ? subscribeMembership : noSubscription, () => (signedIn ? membership : null), () => null);
}

/** After signing out or in as someone else. */
export function forgetMembership() {
  membership = null;
  membershipLoad = null;
  memberListeners.forEach((listener) => listener());
  // Whoever is still watching gets the new answer.
  if (memberListeners.size) void loadMembership();
}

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
