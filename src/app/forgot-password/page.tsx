import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/AuthShell";

import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Reset your password",
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell variant="account">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
