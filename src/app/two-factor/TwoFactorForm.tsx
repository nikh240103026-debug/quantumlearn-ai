"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronDown, Loader2, Smartphone } from "lucide-react";

import { AuthHeading, inputClass, Notice, SubmitButton, textLink } from "@/components/auth/AuthForm";
import { callApi } from "@/components/ui/useApi";
import { isRateLimited, NETWORK_MESSAGE } from "@/lib/auth-errors";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { afterSignInPath, safeReturnPath } from "@/lib/return-to";

function nextPath(): string {
  const asked = new URLSearchParams(window.location.search).get("next");
  // Changing a forgotten password needs the code first; then go back and finish.
  if (asked === "/reset-password?recovery=1") return asked;
  const next = safeReturnPath(asked);
  // /admin is a protected page in its own right; everything else goes through /auth/continue.
  return next === "/admin" ? "/admin" : afterSignInPath(next);
}

export function TwoFactorForm() {
  const [status, setStatus] = useState<"checking" | "ready" | "signed-out">("checking");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [recovery, setRecovery] = useState("");
  const [recoveryProblem, setRecoveryProblem] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { auth } = createSupabaseBrowserClient();
      try {
        const [{ data: level }, { data: factors, error }] = await Promise.all([
          auth.mfa.getAuthenticatorAssuranceLevel(),
          auth.mfa.listFactors(),
        ]);
        if (!alive) return;
        if (error || !level?.currentLevel) return setStatus("signed-out");
        // Already verified, or no code needed: carry on. listFactors asks
        // the server, so a stale browser copy of the account can't mislead it.
        const totp = factors?.totp ?? [];
        if (level.currentLevel === "aal2" || totp.length === 0) return window.location.replace(nextPath());
        setFactorId(totp[0].id);
        setStatus("ready");
      } catch {
        if (alive) setStatus("ready");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function verify(value: string) {
    if (busy || value.length !== 6) return;
    setBusy(true);
    setProblem("");

    const { auth } = createSupabaseBrowserClient();
    try {
      let id = factorId;
      if (!id) {
        const { data } = await auth.mfa.listFactors();
        id = data?.totp[0]?.id ?? null;
      }
      if (!id) {
        setBusy(false);
        setStatus("signed-out");
        return;
      }

      const { error } = await auth.mfa.challengeAndVerify({ factorId: id, code: value });
      if (error) {
        setBusy(false);
        setCode("");
        setProblem(isRateLimited(error) ? "Too many tries. Wait a minute, then use the newest code." : "That code isn't right. Try the newest one from your app.");
        codeRef.current?.focus();
        return;
      }
    } catch {
      setBusy(false);
      setProblem(NETWORK_MESSAGE);
      return;
    }

    // A full load, so the server sees the upgraded session.
    window.location.replace(nextPath());
  }

  async function recover(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setRecoveryProblem("");
    try {
      await callApi("/api/account/recovery-codes", "PUT", { code: recovery });
      // Refresh so this browser's copy of the account no longer lists the removed factor.
      await createSupabaseBrowserClient().auth.refreshSession().catch(() => undefined);
      window.location.replace("/settings");
    } catch (error) {
      setBusy(false);
      setRecoveryProblem(error instanceof Error ? error.message : "Something went wrong.");
    }
  }

  async function switchAccount() {
    await createSupabaseBrowserClient().auth.signOut({ scope: "local" }).catch(() => undefined);
    window.location.replace("/login");
  }

  if (status === "checking") {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white/[.04] p-5 text-sm text-white/65" role="status">
        <Loader2 size={18} className="animate-spin" aria-hidden />
        Checking your sign-in…
      </div>
    );
  }

  if (status === "signed-out") {
    return (
      <>
        <AuthHeading title="Please sign in again" subtitle="Your sign-in has ended. Enter your email and password, then your two-factor code." />
        <Link
          href="/login"
          className="flex w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-3.5 text-[15px] font-semibold text-white transition hover:bg-blue-500"
        >
          Go to sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <span className="mb-6 hidden h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-200 lg:flex">
        <Smartphone size={22} aria-hidden />
      </span>
      <AuthHeading title="Two-factor sign-in" subtitle="Open your authenticator app and enter the 6-digit code for QuantumLearn." />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void verify(code);
        }}
        className="space-y-5"
      >
        <label htmlFor="code" className="sr-only">
          6-digit code
        </label>
        <input
          ref={codeRef}
          id="code"
          aria-label="6-digit code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(digits);
            if (problem) setProblem("");
            // Submit as soon as the sixth digit is typed or pasted.
            if (digits.length === 6) void verify(digits);
          }}
          className={`${inputClass(Boolean(problem))} py-4 text-center font-mono text-3xl tracking-[0.5em] placeholder:text-white/15`}
        />

        {problem && <Notice tone="error">{problem}</Notice>}

        <SubmitButton loading={busy} disabled={code.length !== 6} loadingText="Checking…">
          Verify and continue
        </SubmitButton>
      </form>

      <details className="group mt-6 rounded-2xl bg-white/[.04] [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-sm font-medium text-white/75 transition hover:bg-white/[.04]">
          Lost your phone?
          <ChevronDown size={18} className="text-white/50 transition-transform duration-300 group-open:rotate-180" aria-hidden />
        </summary>
        <form onSubmit={(event) => void recover(event)} className="space-y-4 px-4 pb-5 pt-1">
          <p className="text-sm leading-6 text-white/60">
            Enter one of the recovery codes you saved. It turns two-factor sign-in off so you can set it up again on a new phone.
          </p>
          <input
            aria-label="Recovery code"
            className={`${inputClass(Boolean(recoveryProblem))} font-mono uppercase tracking-wider`}
            value={recovery}
            onChange={(event) => setRecovery(event.target.value)}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            required
          />
          {recoveryProblem && <Notice tone="error">{recoveryProblem}</Notice>}
          <button
            disabled={busy}
            className="w-full rounded-xl bg-white/[.08] px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/[.13] disabled:opacity-60"
          >
            Use recovery code
          </button>
        </form>
      </details>

      <p className="mt-8 text-center text-sm text-white/55">
        Not you?{" "}
        <button type="button" onClick={() => void switchAccount()} className={textLink}>
          Sign in with a different account
        </button>
      </p>
    </>
  );
}
