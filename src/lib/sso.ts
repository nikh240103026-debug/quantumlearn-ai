// Off until SAML is set up in Supabase (needs its Pro plan).
export const SSO_ENABLED = process.env.NEXT_PUBLIC_SSO_ENABLED === "true";

/** The domain of an email address, or "" if it isn't one. */
export function emailDomain(email: string): string {
  return /^[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(email.trim().toLowerCase())?.[1] ?? "";
}
