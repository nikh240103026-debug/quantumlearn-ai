"use client";

import { useState } from "react";
import Link from "next/link";

import { card, input, primary, Problem } from "@/components/ui/Plain";
import { emailDomain } from "@/lib/sso";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { AFTER_SIGN_IN, readReturnPath } from "@/lib/return-to";

export function SsoForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  return (
    <form
      className={card}
      onSubmit={async (event) => {
        event.preventDefault();
        const domain = emailDomain(email);
        if (!domain) return setProblem("Enter your college email address.");
        setBusy(true);
        setProblem("");
        const { data, error } = await createSupabaseBrowserClient().auth.signInWithSSO({
          domain,
          options: {
            redirectTo: `${window.location.origin}/auth/callback?flow=sso&next=${encodeURIComponent(
              readReturnPath() ?? AFTER_SIGN_IN,
            )}`,
          },
        });
        if (error || !data?.url) {
          setBusy(false);
          setProblem("Your college isn't set up here yet. Use your normal login.");
        } else {
          window.location.assign(data.url);
        }
      }}
    >
      <label htmlFor="sso-email" className="text-sm font-semibold">College email</label>
      <input id="sso-email" type="email" className={`${input} mt-3`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      <p className="mt-3 text-sm leading-6 text-white/70">
        This is a separate account from one you made with a password. By continuing you agree to the{" "}
        <Link href="/terms" className="text-blue-300">Terms</Link> and <Link href="/privacy" className="text-blue-300">Privacy Policy</Link>.
      </p>
      <button className={`${primary} mt-4`} disabled={busy}>Continue</button>
      <div className="mt-4"><Problem>{problem}</Problem></div>
    </form>
  );
}
