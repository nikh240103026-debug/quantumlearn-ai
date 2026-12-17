"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { offerFor, type Offer, type PremiumRequest } from "@/lib/premium-catalog";
import { loadOffers, PREMIUM_EVENT } from "./premium-client";
import { PremiumDialog } from "./PremiumDialog";

type Shown = { request: PremiumRequest; offer: Offer; path: string };

/** Mounted once in the root layout: shows the premium box when openPremium() asks. */
export function PremiumHost() {
  const pathname = usePathname() ?? "/";
  const [shown, setShown] = useState<Shown | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const request = (event as CustomEvent<PremiumRequest>).detail;
      void loadOffers().then((offers) => {
        const offer = offerFor(offers, request);
        if (!offer) return;
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setShown({ request, offer, path: window.location.pathname });
      });
    };
    window.addEventListener(PREMIUM_EVENT, onOpen);
    return () => window.removeEventListener(PREMIUM_EVENT, onOpen);
  }, []);

  const close = useCallback(() => {
    setShown(null);
    opener.current?.focus();
  }, []);

  // Moving to another page closes it.
  if (!shown || shown.path !== pathname) return null;
  return <PremiumDialog key={`${shown.offer.id}:${shown.request.reason ?? ""}`} offer={shown.offer} request={shown.request} onClose={close} />;
}
