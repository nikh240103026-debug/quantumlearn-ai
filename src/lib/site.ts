/**
 * Single source of truth for brand, contact and legal details shown
 * across the marketing site, footer and policy pages.
 *
 * Before launch, confirm every value here is real: the mailboxes must
 * exist and be monitored, and the legal entity / jurisdiction must
 * match how the business is actually registered.
 */
export const site = {
  name: "QuantumLearn AI",
  shortName: "QuantumLearn",
  tagline: "Learn quantum computing by building it.",
  description:
    "An AI-powered platform for learning quantum computing through structured lessons, a live circuit simulator, multi-SDK coding and an AI tutor.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.quantumlearnai.app",
  // Every address the site answers on: links to any of them are its own
  // (college learning sites may still use the older address).
  addresses: ["https://www.quantumlearnai.app", "https://quantumlearnai.app", "https://quantumlearnai.vercel.app"],
  youtubeChannel: "https://www.youtube.com/@QuantumLearn_ai",

  // Contact mailboxes
  supportEmail: "ai.quantumlearn@gmail.com",
  privacyEmail: "ai.quantumlearn@gmail.com",
  securityEmail: "ai.quantumlearn@gmail.com",

  // Legal
  // Operator. REQUIRED before launch: fill these in (npm run legal:check).
  operatorName: "",
  operatorAddress: "",
  country: "India",
  courts: "",
  grievanceOfficer: "",
  grievancePhone: "",
  grievanceEmail: "ai.quantumlearn@gmail.com",
  legalName: "QuantumLearn AI",
  policiesUpdated: "December 18, 2026",
} as const;
