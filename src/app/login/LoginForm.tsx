"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Building2 } from "lucide-react";

import { GoogleSignIn, GOOGLE_ENABLED } from "@/components/auth/GoogleSignIn";
import { AuthHeading, Field, Notice, OrDivider, PasswordInput, SubmitButton, TextInput, textLink } from "@/components/auth/AuthForm";
import { useCooldown } from "@/components/auth/useCooldown";
import {
  emailProblem,
  emailSendErrorMessage,
  isEmailNotConfirmed,
  NETWORK_MESSAGE,
  normaliseEmail,
  signInErrorMessage,
} from "@/lib/auth-errors";
import { SSO_ENABLED } from "@/lib/sso";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { afterSignInPath, emailLinkRedirect, takeNextFromUrl } from "@/lib/return-to";

// Messages other pages send here with ?signup= / ?error= / ...
const URL_MESSAGES: { param: string; value: string; tone: "error" | "success" | "info"; text: string }[] = [
  { param: "signup", value: "success", tone: "success", text: "Account created. Check your inbox and open the confirmation link, then sign in." },
  { param: "security", value: "logout_all", tone: "info", text: "You've been signed out on all devices. Sign in again to continue." },
  { param: "reset", value: "success", tone: "success", text: "Your password has been updated. Sign in with your new password." },
  { param: "error", value: "confirmation_failed", tone: "error", text: "That email link is invalid or has expired. Sign in, or ask for a new link." },
  { param: "error", value: "google_failed", tone: "error", text: "Google sign-in didn't complete. Please try again." },
  { param: "error", value: "sso_failed", tone: "error", text: "College sign-in didn't complete. Please try again." },
  { param: "error", value: "suspended", tone: "error", text: "This account has been suspended. Contact support if you think this is a mistake." },
  { param: "session", value: "expired", tone: "info", text: "Your session ended. Please sign in again." },
];

type Errors = { email?: string; password?: string };

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");
  const [cooldown, startCooldown] = useCooldown();

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Read ?next= before the address bar is tidied below.
    takeNextFromUrl();

    const params = new URLSearchParams(window.location.search);
    const match = URL_MESSAGES.find((message) => params.get(message.param) === message.value);
    if (match) setNotice({ tone: match.tone, text: match.text });

    const next = params.get("next");
    if (match || params.has("error")) {
      window.history.replaceState({}, "", next ? `/login?next=${encodeURIComponent(next)}` : "/login");
    }
  }, []);

  function clearFeedback() {
    setFormError("");
    setNotice(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    setUnconfirmed(false);

    const found: Errors = {
      email: emailProblem(email) ?? undefined,
      password: password ? undefined : "Enter your password.",
    };
    setErrors(found);
    if (found.email) return emailRef.current?.focus();
    if (found.password) return passwordRef.current?.focus();

    setLoading(true);
    const supabase = createSupabaseBrowserClient();

    try {
      const { error } = await supabase.auth.signInWithPassword({ email: normaliseEmail(email), password });

      if (error) {
        setLoading(false);
        setUnconfirmed(isEmailNotConfirmed(error));
        setFormError(signInErrorMessage(error));
        return;
      }
    } catch {
      setLoading(false);
      setFormError(NETWORK_MESSAGE);
      return;
    }

    // Security log (IP + device only, never tokens). keepalive lets it
    // finish while the browser moves on, so sign-in isn't slowed down.
    void fetch("/api/account/security", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event_type: "login_success" }),
      keepalive: true,
    }).catch(() => undefined);

    const returnTo = takeNextFromUrl();
    let needsCode = false;
    try {
      const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      needsCode = data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
    } catch {
      // The server asks for the code anyway if it's needed.
    }

    // A full page load, so the server sees the new session. The button
    // keeps spinning until the next page appears.
    window.location.assign(
      needsCode ? `/two-factor${returnTo ? `?next=${encodeURIComponent(returnTo)}` : ""}` : afterSignInPath(returnTo),
    );
  }

  async function resendConfirmation() {
    if (cooldown || resendState === "sending") return;
    setResendState("sending");
    try {
      const { error } = await createSupabaseBrowserClient().auth.resend({
        type: "signup",
        email: normaliseEmail(email),
        options: { emailRedirectTo: emailLinkRedirect() },
      });
      if (error) {
        setResendState("idle");
        setFormError(emailSendErrorMessage(error));
        return;
      }
      setResendState("sent");
      startCooldown(60);
    } catch {
      setResendState("idle");
      setFormError(NETWORK_MESSAGE);
    }
  }

  return (
    <>
      <AuthHeading
        title="Sign in to QuantumLearn"
        subtitle={
          <>
            New here?{" "}
            <Link href="/signup" className={textLink}>
              Create a free account
            </Link>
          </>
        }
      />

      {notice && (
        <div className="mb-6">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
        <Field id="email" label="Email address" error={errors.email}>
          <TextInput
            ref={emailRef}
            id="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            value={email}
            onValue={(value) => {
              setEmail(value);
              if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
            }}
            error={errors.email}
            autoFocus
          />
        </Field>

        <Field
          id="password"
          label="Password"
          error={errors.password}
          aside={
            <Link href="/forgot-password" className="text-[13px] font-medium text-blue-300 transition hover:text-blue-200">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            ref={passwordRef}
            id="password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onValue={(value) => {
              setPassword(value);
              if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
            }}
            error={errors.password}
          />
        </Field>

        {formError && (
          <Notice
            tone="error"
            action={
              unconfirmed ? (
                <button
                  type="button"
                  onClick={() => void resendConfirmation()}
                  disabled={cooldown > 0 || resendState === "sending"}
                  className="text-sm font-semibold text-white underline underline-offset-4 disabled:no-underline disabled:opacity-60"
                >
                  {resendState === "sending"
                    ? "Sending…"
                    : cooldown
                      ? `Link sent. Resend in ${cooldown}s`
                      : "Resend confirmation email"}
                </button>
              ) : null
            }
          >
            {formError}
          </Notice>
        )}

        <SubmitButton loading={loading} loadingText="Signing in…">
          Sign in
        </SubmitButton>
      </form>

      {(GOOGLE_ENABLED || SSO_ENABLED) && (
        <>
          <OrDivider />
          <div className="space-y-3">
            <GoogleSignIn showTerms={false} />
            {SSO_ENABLED && (
              <Link
                href="/sso"
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-white/[.07] px-5 py-3.5 text-[15px] font-semibold text-white transition hover:bg-white/[.12]"
              >
                <Building2 size={18} aria-hidden />
                Sign in with your college
              </Link>
            )}
          </div>
        </>
      )}

      <p className="mt-8 text-center text-xs leading-5 text-white/40">
        By signing in you agree to our{" "}
        <Link href="/terms" className="text-white/60 hover:text-white">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="text-white/60 hover:text-white">
          Privacy Policy
        </Link>
        . Trouble signing in?{" "}
        <Link href="/contact" className="text-white/60 hover:text-white">
          Contact us
        </Link>
        .
      </p>
    </>
  );
}
