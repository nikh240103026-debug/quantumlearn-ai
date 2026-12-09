"use client";

import { useEffect, useState } from "react";
import { Wrench } from "lucide-react";

/*
 * Site-wide notice while an admin has maintenance mode on (/admin/settings).
 * Rendered inside <SiteChrome>, so it never shows in the admin console,
 * which has its own banner.
 *
 * Fetched in the browser rather than rendered on the server: most pages
 * are prerendered, and a server-rendered notice would be frozen into them.
 */
export function MaintenanceBanner() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const response = await fetch("/api/status/platform");
        if (!response.ok) return;
        const data = (await response.json()) as { maintenance?: unknown; message?: unknown };
        if (!cancelled) {
          setMessage(data.maintenance === true && typeof data.message === "string" ? data.message : null);
        }
      } catch {
        // Offline or blocked: show nothing.
      }
    }

    void check();
    // Pick up the switch being turned off again without a reload.
    const timer = window.setInterval(() => void check(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  if (!message) return null;

  return (
    <div role="status" className="relative z-[60] bg-amber-400/15 px-4 py-2.5 text-center text-sm text-amber-100">
      <span className="inline-flex items-center gap-2">
        <Wrench size={15} aria-hidden className="shrink-0 text-amber-300" />
        {message}
      </span>
    </div>
  );
}
