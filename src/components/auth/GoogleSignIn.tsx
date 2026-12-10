"use client";

import { useState } from "react";
import Link from "next/link";

import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { AFTER_SIGN_IN, takeNextFromUrl } from "@/lib/return-to";

// Off until the Google provider is configured in Supabase; otherwise the
// button would send people to an error page.
export const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";

export function GoogleSignIn({ className = "", showTerms = true }: { className?: string; showTerms?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  if (!GOOGLE_ENABLED) return null;

  async function signIn() {
    setBusy(true);
    setFailure("");

    try {
      const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?flow=google&next=${encodeURIComponent(
            takeNextFromUrl() ?? AFTER_SIGN_IN,
          )}`,
          queryParams: { prompt: "select_account" },
        },
      });

      if (error) throw error;
      // The browser is now leaving for Google; stay busy until it does.
    } catch {
      setBusy(false);
      setFailure("Unable to start Google sign-in. Please try again.");
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => void signIn()}
        disabled={busy}
        className="flex w-full items-center justify-center gap-3 rounded-xl bg-white px-5 py-3.5 text-[15px] font-semibold text-slate-900 transition hover:bg-slate-200 focus-visible:bg-slate-200 active:scale-[.99] disabled:opacity-60"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
          <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.8 24c0-1.6.3-3.1.7-4.6l-7.9-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.2z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>
      {showTerms && (
        <p className="mt-2 text-center text-[11px] leading-5 text-white/45">
          By continuing you agree to the{" "}
          <Link href="/terms" className="text-white/70 hover:text-white">Terms</Link> and{" "}
          <Link href="/privacy" className="text-white/70 hover:text-white">Privacy Policy</Link>.
        </p>
      )}
      {failure && <p role="alert" className="mt-2 text-center text-xs text-red-200">{failure}</p>}
    </div>
  );
}
