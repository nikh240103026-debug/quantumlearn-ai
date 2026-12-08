"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import { rememberReturnPath } from "@/lib/return-to";

/**
 * Remembers the page you're on (in this tab), so signing in from any
 * "Log in" link or button brings you back here instead of the dashboard.
 * Sign-in pages themselves are never remembered.
 */
export function ReturnTracker() {
  const pathname = usePathname();

  useEffect(() => {
    rememberReturnPath(window.location.pathname + window.location.search);
  }, [pathname]);

  return null;
}
