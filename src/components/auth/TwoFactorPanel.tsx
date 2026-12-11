"use client";

import { useEffect, useState } from "react";

import { RecoveryCodes } from "@/components/auth/RecoveryCodes";
import { input, primary, Problem, secondary } from "@/components/ui/Plain";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type Pending = { id: string; qr: string; secret: string };

export function TwoFactorPanel({ onChange }: { onChange?: (on: boolean) => void } = {}) {
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined);
  const [pending, setPending] = useState<Pending | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let active = true;
    createSupabaseBrowserClient()
      .auth.mfa.listFactors()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setProblem("Two-factor sign-in couldn't be checked.");
        else setFactorId(data.totp[0]?.id ?? null);
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const mfa = () => createSupabaseBrowserClient().auth.mfa;

  async function begin() {
    // Clear setups that were started but never finished.
    const { data: existing } = await mfa().listFactors();
    for (const factor of existing?.all ?? []) {
      if (factor.status === "unverified") await mfa().unenroll({ factorId: factor.id });
    }
    const { data, error } = await mfa().enroll({ factorType: "totp", friendlyName: `Authenticator ${Date.now()}` });
    if (error) throw error;
    setPending({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirm() {
    const { error } = await mfa().challengeAndVerify({ factorId: pending!.id, code: code.trim() });
    if (error) throw new Error("That code isn't right. Try the newest one.");
    setFactorId(pending!.id);
    setPending(null);
    setCode("");
    onChange?.(true);
  }

  async function turnOff() {
    // Removing a factor needs a fresh code, so a borrowed session can't do it.
    const check = await mfa().challengeAndVerify({ factorId: factorId!, code: code.trim() });
    if (check.error) throw new Error("That code isn't right. Try the newest one.");
    const { error } = await mfa().unenroll({ factorId: factorId! });
    if (error) throw error;
    setFactorId(null);
    setCode("");
    onChange?.(false);
  }

  const codeInput = (
    <input aria-label="6-digit code" className={`${input} max-w-40`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" />
  );

  return (
    <section className="mt-5 rounded-xl bg-white/[.04] p-5">
      <h3 className="text-sm font-semibold">Two-factor sign-in</h3>
      <p className="mt-1 text-xs leading-5 text-white/60">
        Asks for a code from an authenticator app when you sign in on the website. After turning it on,
        create recovery codes so losing your phone can&apos;t lock you out.
      </p>
      <div className="mt-4 space-y-3">
        {pending ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pending.qr} alt="QR code for your authenticator app" width={180} height={180} className="rounded-lg bg-white p-2" />
            <p className="break-all font-mono text-xs text-white/70">{pending.secret}</p>
            {codeInput}
            <button type="button" className={primary} disabled={busy || code.trim().length !== 6} onClick={() => void run(confirm)}>Turn on</button>
          </>
        ) : factorId ? (
          <>
            <p className="text-sm text-emerald-300">On</p>
            {codeInput}
            <button type="button" className={secondary} disabled={busy || code.trim().length !== 6} onClick={() => void run(turnOff)}>Turn off</button>
            <RecoveryCodes factorId={factorId} />
          </>
        ) : factorId === null ? (
          <button type="button" className={primary} disabled={busy} onClick={() => void run(begin)}>Set up</button>
        ) : null}
        <Problem>{problem}</Problem>
      </div>
    </section>
  );
}
