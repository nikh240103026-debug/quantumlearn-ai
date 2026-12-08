"use client";

import { useState, type FormEvent } from "react";

import { card, input, PlainPage, primary, Problem, secondary } from "@/components/ui/Plain";
import { callApi } from "@/components/ui/useApi";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { afterSignInPath } from "@/lib/return-to";

export default function TwoFactorPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [recovery, setRecovery] = useState("");

  async function recover(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await callApi("/api/account/recovery-codes", "PUT", { code: recovery });
      window.location.replace("/settings");
    } catch (error) {
      setBusy(false);
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");

    const { auth } = createSupabaseBrowserClient();
    const { data, error } = await auth.mfa.listFactors();
    const factor = data?.totp[0];

    if (error || !factor) {
      setBusy(false);
      setProblem("Please sign in again.");
      return;
    }

    const result = await auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (result.error) {
      setBusy(false);
      setProblem("That code isn't right. Try the newest one.");
      return;
    }

    const next = new URLSearchParams(window.location.search).get("next");
    // A full load, so the server sees the upgraded session.
    window.location.replace(next === "/admin" ? "/admin" : afterSignInPath(next));
  }

  return (
    <PlainPage title="Enter your code" intro="Open your authenticator app and type the 6-digit code.">
      <form onSubmit={(event) => void submit(event)} className={`${card} max-w-sm space-y-4`}>
        <input aria-label="6-digit code" autoFocus className={input} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className={primary} disabled={busy || code.trim().length !== 6}>Continue</button>
        <Problem>{problem}</Problem>
      </form>
      <details className="max-w-sm">
        <summary className="cursor-pointer text-sm text-white/70">Lost your phone?</summary>
        <form onSubmit={(event) => void recover(event)} className={`${card} mt-3 space-y-4`}>
          <p className="text-sm text-white/70">A recovery code turns two-factor off so you can set it up again.</p>
          <input aria-label="Recovery code" className={input} value={recovery} onChange={(e) => setRecovery(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" maxLength={40} autoComplete="off" required />
          <button className={secondary} disabled={busy}>Use recovery code</button>
        </form>
      </details>
    </PlainPage>
  );
}
