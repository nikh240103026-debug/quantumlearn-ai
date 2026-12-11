import type { MetadataRoute } from "next";

import { site } from "@/lib/site";

// Pages that need an account or hold nothing worth finding in a search.
// /verify/ stays crawlable so its noindex tag can be seen.
const PRIVATE = [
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
];

/*
 * AI assistants and AI search. They are welcome on every public page: we
 * want them to read the lessons, glossary and help guides, answer people's
 * questions from them and point people here. Naming them makes that
 * explicit (some only crawl when they are named), and gives one place to
 * change it. /llms.txt describes the site for them.
 */
const AI_AGENTS = [
  // OpenAI: search index, live browsing for a user, model training
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  // Anthropic
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  // Perplexity
  "PerplexityBot",
  "Perplexity-User",
  // Google (Gemini and AI answers), Apple, Microsoft, Meta, Amazon
  "Google-Extended",
  "Applebot-Extended",
  "bingbot",
  "meta-externalagent",
  "Amazonbot",
  // Others that power assistants and AI search
  "DuckAssistBot",
  "MistralAI-User",
  "cohere-ai",
  "YouBot",
  "CCBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_AGENTS, allow: ["/", "/llms.txt", "/llms-full.txt"], disallow: PRIVATE },
    ],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
