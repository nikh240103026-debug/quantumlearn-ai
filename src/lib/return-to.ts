/*
 * "Back to where you were" after signing in.
 *
 * The page someone was on when they chose to sign in travels as a
 * `next` path: in the /login?next= link, in this tab's sessionStorage
 * (see ReturnTracker), and through the OAuth and email-link redirects.
 * After sign-in, /auth/continue runs the usual checks (age, new-account
 * welcome) and then opens that page.
 */

export const AFTER_SIGN_IN = "/dashboard";
export const RETURN_KEY = "quantumlearn_return_to";

// Pages that are part of signing in (or make no sense to return to).
const AUTH_PATH =
  /^\/(login|signup|forgot-password|reset-password|two-factor|sso|auth|verify|age-check|welcome|unsubscribe|lti)(\/|$)/;

/** A same-site path that is safe to redirect to, or null. */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 1000) return null;
  // Same-site paths only: not "//evil.example", "/\evil", or a full URL.
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, "https://return.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "https://return.invalid" || AUTH_PATH.test(url.pathname)) return null;

  return url.pathname + url.search + url.hash;
}

/** Where to send someone right after a successful sign-in. */
export function afterSignInPath(next: unknown): string {
  const path = safeReturnPath(next);
  // Signing in from the home page (or with no page) opens the dashboard.
  if (!path || path === "/" || path === AFTER_SIGN_IN) return AFTER_SIGN_IN;
  return `/auth/continue?next=${encodeURIComponent(path)}`;
}

/** /login link that comes back to `path` afterwards. */
export function signInPath(path: string): string {
  const safe = safeReturnPath(path);
  return safe && safe !== "/" ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}

/* ------------------------------------------------------------ browser only */

/** The page to return to in this tab, if any. */
export function readReturnPath(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return safeReturnPath(sessionStorage.getItem(RETURN_KEY));
  } catch {
    return null;
  }
}

export function rememberReturnPath(path: string) {
  const safe = safeReturnPath(path);
  if (!safe) return;
  try {
    sessionStorage.setItem(RETURN_KEY, safe);
  } catch {
    // Storage blocked: sign-in still works, it just opens the dashboard.
  }
}

/** Where an emailed sign-up confirmation link should land (back to their page). */
export function emailLinkRedirect(): string {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(readReturnPath() ?? AFTER_SIGN_IN)}`;
}

/**
 * On /login and /signup: an explicit ?next= wins over the remembered page.
 * Returns the path the sign-in should come back to (or null).
 */
export function takeNextFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const next = safeReturnPath(new URLSearchParams(window.location.search).get("next"));
  if (next) rememberReturnPath(next);
  return next ?? readReturnPath();
}
