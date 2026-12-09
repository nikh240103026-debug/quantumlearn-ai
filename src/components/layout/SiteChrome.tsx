"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/*
 * Site navigation, the site command palette and the floating tutor are
 * hidden inside the admin console, which has its own shell (and its own
 * Ctrl+K palette).
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <>{children}</>;
}
