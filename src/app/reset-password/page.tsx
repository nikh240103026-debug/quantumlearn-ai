import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/AuthShell";

import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthShell variant="account">
      <ResetPasswordForm />
    </AuthShell>
  );
}
