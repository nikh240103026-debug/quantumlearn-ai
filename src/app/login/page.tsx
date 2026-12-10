import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/AuthShell";

import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to QuantumLearn AI to continue your courses, circuits and practice.",
  alternates: { canonical: "/login" },
};

// Signed-in visitors are sent on by src/proxy.ts before this renders.
export default function LoginPage() {
  return (
    <AuthShell variant="signin">
      <LoginForm />
    </AuthShell>
  );
}
