"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ComponentProps, type MouseEvent } from "react";

import type { PremiumRequest } from "@/lib/premium-catalog";
import { openPremium } from "./premium-client";

/**
 * A link to something locked: a plain click opens the premium box instead.
 * If nothing on sale unlocks it, the link is followed as usual. A new-tab
 * click still opens the page, which shows its own lock.
 */
export function PremiumLink({ request, onClick, ...props }: ComponentProps<typeof Link> & { request: PremiumRequest }) {
  const router = useRouter();
  const href = typeof props.href === "string" ? props.href : null;

  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void openPremium(request).then((opened) => {
      if (!opened && href) router.push(href);
    });
  };

  return <Link {...props} onClick={open} data-premium={request.kind} />;
}

/** Opens the premium box once the page has loaded, e.g. after a locked lesson sent the learner here. */
export function PremiumOnArrival({ request }: { request: PremiumRequest }) {
  const { kind, courseId, reason } = request;
  useEffect(() => {
    void openPremium({ kind, courseId, reason });
  }, [kind, courseId, reason]);
  return null;
}
