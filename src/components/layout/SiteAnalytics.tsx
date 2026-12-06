"use client";

import { Analytics } from "@vercel/analytics/next";

import { safePath } from "@/lib/monitoring/redact";

// Cookie-free page-view counts. Only the bare path is ever sent: query
// strings and fragments can contain password-reset and sign-in tokens.
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const { origin, pathname } = new URL(event.url);
        if (pathname.startsWith("/admin")) return null;
        return { ...event, url: `${origin}${safePath(pathname)}` };
      }}
    />
  );
}
