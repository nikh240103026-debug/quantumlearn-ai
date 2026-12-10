"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { AuthHeading, Field, Notice, SubmitButton, TextInput, textLink } from "@/components/auth/AuthForm";
import { NETWORK_MESSAGE } from "@/lib/auth-errors";
import { emailDomain } from "@/lib/sso";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { AFTER_SIGN_IN, readReturnPath } from "@/lib/return-to";

export function SsoForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const domain = emailDomain(email);
    if (!domain) return setProblem("Enter your college email address.");
    setBusy(true);
    setProblem("");
    try {
      const { data, error } = await createSupabaseBrowserClient().auth.signInWithSSO({
        domain,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?flow=sso&next=${encodeURIComponent(readReturnPath() ?? AFTER_SIGN_IN)}`,
        },
      });
      if (error || !data?.url) {
        setBusy(false);
        setProblem("Your college isn't set up here yet. Use your normal login.");
      } else {
        // Stay busy while the browser leaves for the college's sign-in page.
        window.location.assign(data.url);
      }
    } catch {
      setBusy(false);
      setProblem(NETWORK_MESSAGE);
    }
  }

  return (
    <>
      <Link href="/login" className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-white/55 transition hover:text-white">
        <ArrowLeft size={16} aria-hidden />
        Back to sign in
      </Link>
      <AuthHeading title="College sign-in" subtitle="Use the login your college or company gave you." />

      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-5">
        <Field id="sso-email" label="College email" error={problem}>
          <TextInput
            id="sso-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@college.edu"
            value={email}
            onValue={(value) => {
              setEmail(value);
              if (problem) setProblem("");
            }}
            error={problem}
            autoFocus
          />
        </Field>
        <Notice tone="info">
          This is a separate account from one you made with a password. By continuing you agree to the{" "}
          <Link href="/terms" className={textLink}>Terms</Link> and <Link href="/privacy" className={textLink}>Privacy Policy</Link>.
        </Notice>
        <SubmitButton loading={busy} loadingText="Opening your college sign-in…">
          Continue
        </SubmitButton>
      </form>
    </>
  );
}
