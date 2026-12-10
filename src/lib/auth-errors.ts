/*
 * Shared rules and wording for the sign-in pages (login, signup,
 * forgot / reset password, two-factor). Plain functions, so the same
 * rules are used everywhere and can be unit-tested.
 */

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** What is wrong with an email address, or null. */
export function emailProblem(value: string): string | null {
  const email = normaliseEmail(value);
  if (!email) return "Enter your email address.";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return "Enter a valid email address.";
  return null;
}

/* ------------------------------------------------------------- passwords */

export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { id: "upper", label: "An uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { id: "lower", label: "A lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { id: "number", label: "A number", test: (p: string) => /[0-9]/.test(p) },
] as const;

export const PASSWORD_MAX = 72; // bcrypt (Supabase) ignores anything longer.

/** First unmet password rule as a sentence, or null when the password is fine. */
export function passwordProblem(password: string): string | null {
  if (!password) return "Create a password.";
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  const missing = PASSWORD_RULES.find((rule) => !rule.test(password));
  return missing ? `Password needs: ${missing.label.toLowerCase()}.` : null;
}

export type Strength = { score: 0 | 1 | 2 | 3 | 4; label: string };

/** A rough strength meter: rules met, plus credit for length and symbols. */
export function passwordStrength(password: string): Strength {
  if (!password) return { score: 0, label: "" };
  const met = PASSWORD_RULES.filter((rule) => rule.test(password)).length;
  let score = met <= 2 ? 1 : met === 3 ? 2 : 3;
  if (met === PASSWORD_RULES.length && (password.length >= 12 || /[^A-Za-z0-9]/.test(password))) score = 4;
  if (/^(.)\1+$/.test(password) || /^(password|qwerty|12345678)/i.test(password)) score = 1;
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  return { score: score as Strength["score"], label: labels[score] };
}

/* ---------------------------------------------------------------- errors */

type AuthErrorLike = { message?: string; code?: string; status?: number } | null | undefined;

export const NETWORK_MESSAGE = "We couldn't reach the server. Check your connection and try again.";
const RATE_MESSAGE = "Too many attempts. Please wait a minute and try again.";
const EMAIL_RATE_MESSAGE = "We've sent several emails already. Please wait a few minutes before asking for another.";

function lower(error: AuthErrorLike): string {
  return (error?.message ?? "").toLowerCase();
}

export function isRateLimited(error: AuthErrorLike): boolean {
  return (
    error?.status === 429 ||
    /rate_limit/.test(error?.code ?? "") ||
    /rate limit|too many|security purposes/.test(lower(error))
  );
}

export function isEmailNotConfirmed(error: AuthErrorLike): boolean {
  return error?.code === "email_not_confirmed" || lower(error).includes("email not confirmed");
}

export function isSuspended(error: AuthErrorLike): boolean {
  return error?.code === "user_banned" || /banned/.test(lower(error));
}

/** Message for a failed email + password sign-in. Never says which part was wrong. */
export function signInErrorMessage(error: AuthErrorLike): string {
  if (isEmailNotConfirmed(error)) return "Please confirm your email first. We can send the link again.";
  if (isSuspended(error)) return "This account has been suspended. Contact support if you think this is a mistake.";
  if (isRateLimited(error)) return RATE_MESSAGE;
  if ((error?.status ?? 0) >= 500) return "Sign-in is having trouble right now. Please try again in a moment.";
  return "That email and password don't match. Check them and try again.";
}

/** Message for a failed sign-up. */
export function signUpErrorMessage(error: AuthErrorLike): string {
  const text = lower(error);
  if (error?.code === "user_already_exists" || error?.code === "email_exists" || /already (registered|exists)/.test(text)) {
    return "An account with this email already exists. Sign in instead, or reset your password.";
  }
  if (error?.code === "weak_password" || /password should|weak password|pwned/.test(text)) {
    return "Choose a stronger password: this one is too easy to guess or has appeared in a data breach.";
  }
  if (error?.code === "over_email_send_rate_limit") return EMAIL_RATE_MESSAGE;
  if (isRateLimited(error)) return RATE_MESSAGE;
  if (error?.code === "signup_disabled" || /signups not allowed/.test(text)) return "New sign-ups are paused right now. Please try again later.";
  if (error?.code === "email_address_invalid" || /invalid.*email|email.*invalid/.test(text)) return "Enter a valid email address.";
  return "We couldn't create your account. Please try again.";
}

/** Message for a failed "email me a link" request (reset, resend). */
export function emailSendErrorMessage(error: AuthErrorLike): string {
  if (error?.code === "over_email_send_rate_limit" || isRateLimited(error)) return EMAIL_RATE_MESSAGE;
  return "We couldn't send the email right now. Please try again.";
}

/** Message for a failed password change. */
export function passwordUpdateErrorMessage(error: AuthErrorLike): string {
  const text = lower(error);
  if (error?.code === "same_password" || /different from the old/.test(text)) return "Choose a password you haven't used for this account before.";
  if (error?.code === "weak_password" || /password should|weak password|pwned/.test(text)) {
    return "Choose a stronger password: this one is too easy to guess or has appeared in a data breach.";
  }
  if (error?.code === "insufficient_aal" || /aal2/.test(text)) return "Your account uses two-factor sign-in. Enter your code first.";
  if (error?.code === "session_not_found" || error?.code === "session_expired") return "This reset session has ended. Please request a new link.";
  if (isRateLimited(error)) return RATE_MESSAGE;
  return "We couldn't update your password. Please try again.";
}
