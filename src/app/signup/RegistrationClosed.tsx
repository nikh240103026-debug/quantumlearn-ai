"use client";

import Link from "next/link";

import { AuthHeading, Notice, textLink } from "@/components/auth/AuthForm";

/* Shown instead of the sign-up form while an admin has new sign-ups off. */
export function RegistrationClosed() {
  return (
    <>
      <AuthHeading
        title="Registration is closed for now"
        subtitle={
          <>
            Already have an account?{" "}
            <Link href="/login" className={textLink}>
              Sign in
            </Link>
          </>
        }
      />
      <Notice tone="info">
        We aren&apos;t taking new sign-ups at the moment. Please check back soon.
      </Notice>
    </>
  );
}
