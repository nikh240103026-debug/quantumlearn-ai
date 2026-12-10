import type { Metadata } from "next";
import { connection } from "next/server";

import { AuthShell } from "@/components/auth/AuthShell";
import { getSetting } from "@/lib/platform-settings";

import { RegistrationClosed } from "./RegistrationClosed";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create a free QuantumLearn AI account: courses, a quantum circuit lab, practice tests and an AI tutor.",
  alternates: { canonical: "/signup" },
};

// Signed-in visitors are sent on by src/proxy.ts before this renders.
export default async function SignupPage() {
  // Rendered per request so the "Allow new sign-ups" switch in
  // /admin/settings applies within seconds, not at the next deploy.
  await connection();
  const open = await getSetting("allowRegistrations");

  return (
    <AuthShell variant="signup">
      {open ? <SignupForm /> : <RegistrationClosed />}
    </AuthShell>
  );
}
