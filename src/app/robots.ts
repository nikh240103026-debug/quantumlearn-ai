import type { MetadataRoute } from "next";

import { site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // /verify/ stays crawlable so its noindex tag can be seen.
      disallow: [
        "/admin",
        "/api/",
        "/auth/",
        "/dashboard",
        "/welcome",
        "/notes",
        "/videos",
        "/leaderboard",
        "/invite",
        "/unsubscribe",
        "/progress",
        "/billing",
        "/support",
        "/organization",
        "/lti",
        "/sso",
        "/classes",
        "/projects",
        "/flashcards",
        "/two-factor",
        "/age-check",
        "/settings",
        "/instructor",
        "/forgot-password",
        "/reset-password",
      ],
    },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
