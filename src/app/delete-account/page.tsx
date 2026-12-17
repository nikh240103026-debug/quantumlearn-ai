import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage } from "@/components/legal/LegalPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Delete your account",
  description: `How to delete your ${site.name} account and data.`,
};

// Google Play asks for a public page that explains this.
export default function DeleteAccountPage() {
  return (
    <LegalPage
      eyebrow="Your data"
      title="Delete your account"
      sections={[
        { id: "app", title: "In the app" },
        { id: "web", title: "On the website" },
        { id: "what", title: "What is deleted" },
        { id: "help", title: "If you can't sign in" },
      ]}
      summary={`How to delete your ${site.name} account, on the website or in the mobile app. It takes effect straight away.`}
    >
      <h2 id="app">In the app</h2>
      <p>Open Profile → Delete account, then follow the steps.</p>
      <h2 id="web">On the website</h2>
      <p>
        Sign in and open <Link href="/settings#data">Your account → Your data</Link>. You can download your data
        first on the same page. Deleting asks for your password.
      </p>
      <h2 id="what">What is deleted</h2>
      <p>
        Your login, and the personal data linked to it, such as progress, notes, flashcards and certificates.
        Your name, email and account dates are kept for 180 days, as Indian law requires. Payment records are kept for 8 years
        without the link to your account, as tax law requires. Public community posts may stay without your name, and limited records may be kept for legal or
        security reasons. See the <Link href="/privacy#retention">Privacy Policy</Link>.
      </p>
      <h2 id="help">If you can&apos;t sign in</h2>
      <p>
        Reset your password first, or use the <Link href="/contact">contact page</Link> from the email address
        of your account.
      </p>
    </LegalPage>
  );
}
