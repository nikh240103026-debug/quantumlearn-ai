"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, LockKeyhole } from "lucide-react";

import { AuthHeading, Field, Notice, PasswordChecklist, PasswordInput, SubmitButton, textLink } from "@/components/auth/AuthForm";
import { NETWORK_MESSAGE, passwordProblem, passwordUpdateErrorMessage } from "@/lib/auth-errors";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

const LINK_EXPIRED =
  "This reset link has already been used or has expired. Each link works once, and only the newest reset email's link works. Please request a new one and open it right away.";

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");


  const [ready, setReady] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  // Why the link didn't work, when Supabase or the session told us.
  const [linkProblem, setLinkProblem] = useState("");
  // Set when the email links here with ?token_hash=...&type=recovery.
  // It is verified only when the form is submitted, so email security
  // scanners that open links can't use it up first.
  const [tokenHash, setTokenHash] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let mounted = true;

    /*
     * Only a password-recovery link may open this form. Before, any
     * signed-in session was accepted, so anyone with access to an
     * unlocked, logged-in browser could set a new password here.
     * A recovery link arrives with ?code=... (PKCE), #...type=recovery
     * (implicit flow), or via /auth/callback, which adds ?recovery=1
     * after verifying a recovery token.
     */
    const url = new URL(window.location.href);
    const arrivedFromRecoveryLink =
      url.searchParams.has("code") ||
      url.searchParams.get("recovery") === "1" ||
      url.hash.includes("type=recovery");

    const initializeRecovery = async () => {
      try {
        const linkTokenHash = url.searchParams.get("token_hash");

        if (linkTokenHash && url.searchParams.get("type") === "recovery") {
          if (!mounted) return;

          setTokenHash(linkTokenHash);
          setReady(true);
          setCheckingSession(false);
          return;
        }

        if (!arrivedFromRecoveryLink) {
          if (!mounted) return;

          setReady(false);
          setCheckingSession(false);
          return;
        }

        /*
         * Links requested from the mobile app use the implicit flow:
         * #access_token=...&refresh_token=...&type=recovery. This
         * browser client is PKCE-only and ignores those, so start the
         * session from them here and drop them from the address bar.
         */
        const hash = new URLSearchParams(url.hash.slice(1));
        const accessToken = hash.get("access_token");
        const refreshToken = hash.get("refresh_token");

        /*
         * A rejected link comes back as #error=...&error_code=... (or in
         * the query string). Say why instead of a generic message.
         */
        const linkErrorCode =
          hash.get("error_code") ?? url.searchParams.get("error_code");
        const linkErrorText =
          hash.get("error_description") ??
          url.searchParams.get("error_description");

        if (linkErrorCode || linkErrorText) {
          window.history.replaceState(
            {},
            "",
            `${url.pathname}${url.search}`,
          );

          if (!mounted) return;

          setLinkProblem(
            linkErrorCode === "otp_expired"
              ? LINK_EXPIRED
              : `This reset link didn't work: ${linkErrorText ?? linkErrorCode}. Please request a new one.`,
          );
          setReady(false);
          setCheckingSession(false);
          return;
        }

        if (accessToken && refreshToken) {
          const { error: setSessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (!mounted) return;

          // Only now: a remount (dev Strict Mode) must still see them.
          window.history.replaceState(
            {},
            "",
            `${url.pathname}${url.search}`,
          );

          if (setSessionError) {
            setLinkProblem(
              `This reset link couldn't be used: ${setSessionError.message}. Please request a new one.`,
            );
          }

          setReady(!setSessionError);
          setCheckingSession(false);
          return;
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted) return;

        if (session) {
          setReady(true);
          setCheckingSession(false);
          return;
        }

        /*
         * Give Supabase a moment to process the recovery URL.
         * This is especially important when the page is opened
         * directly from the password-reset email.
         */
        setTimeout(async () => {
          if (!mounted) return;

          const {
            data: { session: recoverySession },
          } = await supabase.auth.getSession();

          if (!mounted) return;

          setReady(Boolean(recoverySession));
          setCheckingSession(false);
        }, 500);
      } catch {
        if (!mounted) return;

        setReady(false);
        setCheckingSession(false);
        setError(
          "Unable to initialize the password reset session. Please request a new reset link.",
        );
      }
    };

    initializeRecovery();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (event === "PASSWORD_RECOVERY") {
        setReady(Boolean(session));
        setCheckingSession(false);
      }

      // A plain sign-in only counts when this page was opened from a
      // recovery link (the link's token signs the user in first).
      if (
        event === "SIGNED_IN" &&
        session &&
        arrivedFromRecoveryLink
      ) {
        setReady(true);
        setCheckingSession(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!ready) {
      setError(
        "This password reset link is invalid or has expired. Please request a new one.",
      );
      return;
    }

    const weak = passwordProblem(password);
    if (weak) {
      setError(weak);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    const supabase = createSupabaseBrowserClient();

    let updateError: { message: string; code?: string; status?: number } | null = null;

    try {
      if (tokenHash) {
        // Use the emailed one-time token now; this signs the user in.
        const { error: verifyError } = await supabase.auth.verifyOtp({
          type: "recovery",
          token_hash: tokenHash,
        });

        if (verifyError) {
          setLoading(false);
          setLinkProblem(
            verifyError.code === "otp_expired" ||
              /expired|invalid/i.test(verifyError.message)
              ? LINK_EXPIRED
              : `This reset link couldn't be used: ${verifyError.message}. Please request a new one.`,
          );
          setReady(false);
          return;
        }

        // Verified: a retry after a failed update reuses this session.
        setTokenHash(null);
        window.history.replaceState({}, "", window.location.pathname);
      }

      ({ error: updateError } = await supabase.auth.updateUser({
        password,
      }));
    } catch {
      setLoading(false);
      setError(NETWORK_MESSAGE);
      return;
    }

    if (updateError) {
      setLoading(false);
      setError(passwordUpdateErrorMessage(updateError));
      return;
    }

    // End the recovery session so the next step really is a fresh
    // sign-in with the new password (the message says "log in").
    await supabase.auth.signOut().catch(() => undefined);

    setLoading(false);
    setPassword("");
    setConfirmPassword("");

    setMessage(
      "Your password has been changed and you've been signed out everywhere. Sign in with your new password.",
    );

    setReady(false);
  }

  if (checkingSession) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white/[.04] p-5 text-sm text-white/65" role="status">
        <Loader2 size={18} className="animate-spin" aria-hidden />
        Checking your reset link…
      </div>
    );
  }

  if (message) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-500/20 text-emerald-200">
          <CheckCircle2 size={30} aria-hidden />
        </span>
        <h2 className="text-[28px] font-semibold tracking-[-0.03em]">Password updated</h2>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-white/65">{message}</p>
        <Link
          href="/login?reset=success"
          className="mt-8 flex w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-3.5 text-[15px] font-semibold text-white transition hover:bg-blue-500"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (!ready) {
    return (
      <>
        <AuthHeading title="This link can't be used" />
        <Notice tone="error">
          {linkProblem || error || "This password reset link is invalid or has expired. Please request a new one."}
        </Notice>
        <Link
          href="/forgot-password"
          className="mt-6 flex w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-3.5 text-[15px] font-semibold text-white transition hover:bg-blue-500"
        >
          Request a new link
        </Link>
        <p className="mt-6 text-center text-sm text-white/55">
          <Link href="/login" className={textLink}>
            Back to sign in
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <span className="mb-6 hidden h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-200 lg:flex">
        <LockKeyhole size={22} aria-hidden />
      </span>
      <AuthHeading title="Choose a new password" subtitle="Pick something you don't use on other sites. You'll be signed out on every device afterwards." />

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
        <Field id="password" label="New password">
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            value={password}
            onValue={(value) => {
              setPassword(value);
              if (error) setError("");
            }}
            autoFocus
          />
          {password && <PasswordChecklist password={password} />}
        </Field>

        <Field id="confirmPassword" label="Confirm new password">
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            placeholder="Type it again"
            value={confirmPassword}
            onValue={(value) => {
              setConfirmPassword(value);
              if (error) setError("");
            }}
          />
        </Field>

        {error && (
          <Notice
            tone="error"
            action={
              /two-factor/.test(error) ? (
                <Link href={`/two-factor?next=${encodeURIComponent("/reset-password?recovery=1")}`} className="font-semibold text-white underline underline-offset-4">
                  Enter your code
                </Link>
              ) : null
            }
          >
            {error}
          </Notice>
        )}

        <SubmitButton loading={loading} loadingText="Saving…">
          Update password
        </SubmitButton>
      </form>

      <Link href="/login" className="mt-8 flex items-center justify-center gap-2 text-sm font-medium text-white/55 transition hover:text-white">
        <ArrowLeft size={16} aria-hidden />
        Back to sign in
      </Link>
    </>
  );
}
