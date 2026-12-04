"use client";

import { useState } from "react";

import { input, Problem, secondary } from "@/components/ui/Plain";
import { callApi } from "@/components/ui/useApi";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

/** Creates new codes. Asks for a current code first when the session needs it. */
export function RecoveryCodes({ factorId }: { factorId: string }) {
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function create() {
    setBusy(true);
    setProblem("");
    try {
      const { mfa } = createSupabaseBrowserClient().auth;
      const { data } = await mfa.getAuthenticatorAssuranceLevel();
      if (data?.currentLevel !== "aal2") {
        const { error } = await mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (error) throw new Error("Enter the newest code from your authenticator app first.");
      }
      setCodes((await callApi<{ codes: string[] }>("/api/account/recovery-codes", "POST")).codes);
      setCode("");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs leading-5 text-white/60">
        Recovery codes let you in if you lose your phone. Each works once. New codes replace the old ones.
      </p>
      {codes ? (
        <>
          <p className="text-sm font-semibold text-amber-200">Save these now. They won&apos;t be shown again.</p>
          <ul className="grid gap-2 rounded-xl bg-black/30 p-4 font-mono text-sm sm:grid-cols-2">
            {codes.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      ) : (
        <>
          <input aria-label="Authenticator code for recovery codes" className={`${input} max-w-52`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Authenticator code" />
          <button type="button" className={secondary} disabled={busy} onClick={() => void create()}>Create recovery codes</button>
        </>
      )}
      <Problem>{problem}</Problem>
    </div>
  );
}
