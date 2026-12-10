"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { createClient } from "@supabase/supabase-js";

import { AuthHeading, Field, Notice, SubmitButton, TextInput, textLink } from "@/components/auth/AuthForm";
import { useCooldown } from "@/components/auth/useCooldown";
import { emailProblem, emailSendErrorMessage, NETWORK_MESSAGE, normaliseEmail } from "@/lib/auth-errors";

/*
 * Reset emails are requested with the implicit flow, not PKCE. A PKCE
 * link (?code=...) only works in the same browser that asked for it
 * (it needs a code verifier stored there), so opening the email on a
 * phone, in the Gmail app or in another browser failed with
 * "PKCE code verifier not found". The implicit link carries the tokens
 * in the URL #fragment; /auth/callback forwards them to /reset-password,
 * which starts the session from them. Works in any browser.
 */
let recoveryClient: ReturnType<typeof createClient> | null = null;

function createRecoveryClient() {
  // One instance, with its own storage key, so it doesn't clash with
  // the app's main client ("Multiple GoTrueClient instances").
  return (recoveryClient ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        flowType: "implicit",
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "sb-password-recovery",
      },
    },
  ));
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, startCooldown] = useCooldown();
  const emailRef = useRef<HTMLInputElement>(null);

  async function send(address: string): Promise<boolean> {
    try {
      // The link goes through /auth/callback, which opens /reset-password.
      // <your-domain>/auth/callback must be in Supabase's allowed Redirect URLs.
      const { error } = await createRecoveryClient().auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/auth/callback?type=recovery`,
      });
      if (error) {
        console.error("Password reset error:", error);
        setProblem(emailSendErrorMessage(error));
        return false;
      }
      return true;
    } catch {
      setProblem(NETWORK_MESSAGE);
      return false;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");

    const found = emailProblem(email);
    setEmailError(found ?? "");
    if (found) return emailRef.current?.focus();

    setLoading(true);
    const address = normaliseEmail(email);
    const ok = await send(address);
    setLoading(false);
    if (ok) {
      setSentTo(address);
      startCooldown(60);
    }
  }

  async function resend() {
    if (!sentTo || cooldown) return;
    setProblem("");
    setLoading(true);
    if (await send(sentTo)) startCooldown(60);
    setLoading(false);
  }

  if (sentTo) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-500/30 to-violet-500/30 text-blue-100">
          <MailCheck size={30} aria-hidden />
        </span>
        <h2 className="text-[28px] font-semibold tracking-[-0.03em]">Check your email</h2>
        {/* Same wording whether or not the account exists, so this page can't be used to find accounts. */}
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-white/65">
          If an account exists for <span className="font-semibold text-white">{sentTo}</span>, we&apos;ve sent a link to reset its
          password. The link works once and expires soon, so open it right away.
        </p>

        <div className="mt-8 space-y-3 rounded-2xl bg-white/[.04] p-5 text-left text-sm leading-6 text-white/60">
          <p className="font-medium text-white/85">Didn&apos;t get it?</p>
          <p>Check spam and promotions. If you signed up with Google or your college, use that button on the sign-in page instead.</p>
          <button
            type="button"
            onClick={() => void resend()}
            disabled={cooldown > 0 || loading}
            className="w-full rounded-xl bg-white/[.08] px-4 py-3 font-semibold text-white transition hover:bg-white/[.13] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Sending…" : cooldown ? `Send again in ${cooldown}s` : "Send again"}
          </button>
          {problem && <p className="text-red-300">{problem}</p>}
        </div>

        <p className="mt-8 text-sm text-white/55">
          <button type="button" onClick={() => setSentTo(null)} className={textLink}>
            Use another email
          </button>
          <span className="mx-2 text-white/25">·</span>
          <Link href="/login" className={textLink}>
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <>
      <Link href="/login" className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-white/55 transition hover:text-white">
        <ArrowLeft size={16} aria-hidden />
        Back to sign in
      </Link>

      <AuthHeading title="Reset your password" subtitle="Enter the email you use for QuantumLearn and we'll send you a secure link to choose a new password." />

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
        <Field id="email" label="Email address" error={emailError}>
          <TextInput
            ref={emailRef}
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            value={email}
            onValue={(value) => {
              setEmail(value);
              if (emailError) setEmailError("");
            }}
            error={emailError}
            autoFocus
          />
        </Field>

        {problem && <Notice tone="error">{problem}</Notice>}

        <SubmitButton loading={loading} loadingText="Sending link…">
          Send reset link
        </SubmitButton>
      </form>

      <p className="mt-8 text-center text-sm text-white/55">
        Remembered it?{" "}
        <Link href="/login" className={textLink}>
          Sign in
        </Link>
      </p>
    </>
  );
}
